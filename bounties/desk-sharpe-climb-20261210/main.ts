import { createHash } from "node:crypto";

export interface DeskEntryConfig {
  harness: "desk/v1";
  campaign: string;
  roundSlug: string;
  entryFeeUsdc: number;
  protocolFeeRate: number;
  syntheticPaths: number;
  roundDurationHours: number;
}

export interface SubmissionRecord {
  submissionId: string;
  account: string;
  receivedAtMs: number;
  files: Record<string, string>;
  strategyFn: (paths: number[][]) => number[][];
  contractConsistent?: boolean;
  recheckPasses?: boolean;
}

export interface PairedSharpeResult {
  headSharpe: number;
  candidateSharpe: number;
  meanSharpeGain: number;
  shrunkGain: number;
  tStatistic: number;
  candidateExposure: number;
  headExposure: number;
  accepted: boolean;
  rejectionReason?: string;
}

export interface EvaluatedSubmission {
  submissionId: string;
  account: string;
  receivedAtMs: number;
  contentHash: string;
  duplicate: boolean;
  credited: boolean;
  classWeight: 0 | 1 | 2 | 3 | 5 | 8;
  evaluation?: PairedSharpeResult;
  reason: string;
}

export interface AccountScore {
  account: string;
  points: number;
  lastCreditedAtMs: number;
  earliestReceiptMs: number;
  creditedSubmissions: string[];
  rank: number;
}

export function createDeskEntry(
  campaign = "sharpe-climb",
  roundSlug = "desk-sharpe-climb-20261210"
): DeskEntryConfig {
  return {
    harness: "desk/v1",
    campaign,
    roundSlug,
    entryFeeUsdc: 0.5,
    protocolFeeRate: 0.15,
    syntheticPaths: 256,
    roundDurationHours: 168,
  };
}

export function hashStrategyFiles(files: Record<string, string>): string {
  const hasher = createHash("sha256");
  const sortedKeys = Object.keys(files).sort();
  for (const key of sortedKeys) {
    const normalizedContent = files[key].replace(/\r\n/g, "\n");
    hasher.update(`${key}\0${normalizedContent.length}\0${normalizedContent}\0`);
  }
  return hasher.digest("hex");
}

function deterministicNormalPair(seedBytes: Buffer, offset: number): [number, number] {
  const u1Raw = seedBytes.readUInt32BE(offset % (seedBytes.length - 4));
  const u2Raw = seedBytes.readUInt32BE((offset + 4) % (seedBytes.length - 4));
  const u1 = Math.max(1e-12, (u1Raw + 0.5) / 4294967296);
  const u2 = (u2Raw + 0.5) / 4294967296;
  const mag = Math.sqrt(-2.0 * Math.log(u1));
  const angle = 2.0 * Math.PI * u2;
  return [mag * Math.cos(angle), mag * Math.sin(angle)];
}

export function generatePairedMarketPaths(
  seed: string,
  pathCount = 256,
  steps = 128
): number[][] {
  const paths: number[][] = [];
  const drift = 0.00025;
  const baseVol = 0.012;

  for (let p = 0; p < pathCount; p++) {
    const path: number[] = [];
    let volState = baseVol;
    let stateHash = createHash("sha256").update(`${seed}:path:${p}`).digest();

    for (let t = 0; t < steps; t += 2) {
      if (t % 8 === 0) {
        stateHash = createHash("sha256").update(stateHash).update(`${p}:${t}`).digest();
      }
      const [z1, z2] = deterministicNormalPair(stateHash, (t % 8) * 3);
      const shocks = [z1, z2];
      for (let k = 0; k < 2 && t + k < steps; k++) {
        const shock = shocks[k];
        volState = Math.max(0.005, Math.min(0.035, 0.94 * volState + 0.06 * baseVol * (1 + Math.abs(shock) * 0.5)));
        const ret = drift + volState * shock;
        path.push(ret);
      }
    }
    paths.push(path);
  }
  return paths;
}

function computePathSharpeAndExposure(
  weights: number[],
  returns: number[],
  costBps: number
): { sharpe: number; exposure: number } {
  const n = Math.min(weights.length, returns.length);
  if (n < 2) {
    return { sharpe: 0, exposure: 0 };
  }
  const netReturns: number[] = [];
  let absExposureSum = 0;
  let prevWeight = 0;
  const costRate = costBps / 10000;

  for (let i = 0; i < n; i++) {
    const w = Math.max(-1, Math.min(1, weights[i]));
    const turnover = Math.abs(w - prevWeight);
    const netRet = w * returns[i] - turnover * costRate;
    netReturns.push(netRet);
    absExposureSum += Math.abs(w);
    prevWeight = w;
  }

  const mean = netReturns.reduce((acc, v) => acc + v, 0) / n;
  let sqDiffSum = 0;
  for (const r of netReturns) {
    const d = r - mean;
    sqDiffSum += d * d;
  }
  const stdev = Math.sqrt(sqDiffSum / (n - 1));
  const annualizedSharpe = stdev > 1e-12 ? (mean / stdev) * Math.sqrt(252) : 0;
  return {
    sharpe: annualizedSharpe,
    exposure: absExposureSum / n,
  };
}

export function evaluatePairedSharpe(
  headWeights: number[][],
  candidateWeights: number[][],
  paths: number[][],
  costBps = 2.0,
  margin = 0.05,
  criticalT = 1.9693,
  exposureFloor = 0.15
): PairedSharpeResult {
  const pathCount = Math.min(paths.length, headWeights.length, candidateWeights.length);
  if (pathCount === 0) {
    return {
      headSharpe: 0,
      candidateSharpe: 0,
      meanSharpeGain: 0,
      shrunkGain: 0,
      tStatistic: 0,
      candidateExposure: 0,
      headExposure: 0,
      accepted: false,
      rejectionReason: "no_paths_evaluated",
    };
  }

  const diffs: number[] = [];
  let headSharpeSum = 0;
  let candSharpeSum = 0;
  let headExpSum = 0;
  let candExpSum = 0;

  for (let i = 0; i < pathCount; i++) {
    const headStats = computePathSharpeAndExposure(headWeights[i], paths[i], costBps);
    const candStats = computePathSharpeAndExposure(candidateWeights[i], paths[i], costBps);
    headSharpeSum += headStats.sharpe;
    candSharpeSum += candStats.sharpe;
    headExpSum += headStats.exposure;
    candExpSum += candStats.exposure;
    diffs.push(candStats.sharpe - headStats.sharpe);
  }

  const headSharpe = headSharpeSum / pathCount;
  const candidateSharpe = candSharpeSum / pathCount;
  const headExposure = headExpSum / pathCount;
  const candidateExposure = candExpSum / pathCount;
  const meanSharpeGain = diffs.reduce((a, b) => a + b, 0) / pathCount;

  let diffSqSum = 0;
  for (const d of diffs) {
    const delta = d - meanSharpeGain;
    diffSqSum += delta * delta;
  }
  const diffStd = pathCount > 1 ? Math.sqrt(diffSqSum / (pathCount - 1)) : 0;
  const se = diffStd / Math.sqrt(pathCount);
  const tStatistic = se > 1e-12 ? (meanSharpeGain - margin) / se : 0;
  const shrunkGain = Math.max(0, meanSharpeGain - margin - 0.5 * se);

  if (headExposure < exposureFloor || candidateExposure < exposureFloor) {
    return {
      headSharpe,
      candidateSharpe,
      meanSharpeGain,
      shrunkGain,
      tStatistic,
      candidateExposure,
      headExposure,
      accepted: false,
      rejectionReason: "below_exposure_floor",
    };
  }

  if (meanSharpeGain <= margin || tStatistic <= criticalT) {
    return {
      headSharpe,
      candidateSharpe,
      meanSharpeGain,
      shrunkGain,
      tStatistic,
      candidateExposure,
      headExposure,
      accepted: false,
      rejectionReason: "insufficient_paired_sharpe_gain",
    };
  }

  return {
    headSharpe,
    candidateSharpe,
    meanSharpeGain,
    shrunkGain,
    tStatistic,
    candidateExposure,
    headExposure,
    accepted: true,
  };
}

export function classifyShrunkGain(shrunkGain: number): 1 | 2 | 3 | 5 | 8 {
  if (shrunkGain >= 0.4) return 8;
  if (shrunkGain >= 0.25) return 5;
  if (shrunkGain >= 0.14) return 3;
  if (shrunkGain >= 0.06) return 2;
  return 1;
}

export function scoreDeskRound(
  submissions: SubmissionRecord[],
  initialHeadFn: (paths: number[][]) => number[][],
  roundOpenMs: number,
  roundCloseMs: number
): { credits: EvaluatedSubmission[]; leaderboard: AccountScore[] } {
  const ordered = [...submissions].sort((a, b) => {
    if (a.receivedAtMs !== b.receivedAtMs) {
      return a.receivedAtMs - b.receivedAtMs;
    }
    return a.submissionId.localeCompare(b.submissionId);
  });

  const seenHashes = new Set<string>();
  const credits: EvaluatedSubmission[] = [];
  const accountMap = new Map<string, AccountScore>();
  let currentHeadFn = initialHeadFn;

  for (const sub of ordered) {
    if (sub.receivedAtMs < roundOpenMs || sub.receivedAtMs > roundCloseMs) {
      credits.push({
        submissionId: sub.submissionId,
        account: sub.account,
        receivedAtMs: sub.receivedAtMs,
        contentHash: hashStrategyFiles(sub.files),
        duplicate: false,
        credited: false,
        classWeight: 0,
        reason: "outside_round_window",
      });
      continue;
    }

    const contentHash = hashStrategyFiles(sub.files);
    if (seenHashes.has(contentHash)) {
      credits.push({
        submissionId: sub.submissionId,
        account: sub.account,
        receivedAtMs: sub.receivedAtMs,
        contentHash,
        duplicate: true,
        credited: false,
        classWeight: 0,
        reason: "duplicate_strategy_files",
      });
      continue;
    }

    if (sub.contractConsistent === false) {
      credits.push({
        submissionId: sub.submissionId,
        account: sub.account,
        receivedAtMs: sub.receivedAtMs,
        contentHash,
        duplicate: false,
        credited: false,
        classWeight: 0,
        reason: "contract_mismatch",
      });
      continue;
    }

    const paths = generatePairedMarketPaths(`${sub.submissionId}:${contentHash}`, 256, 128);
    const headWeights = currentHeadFn(paths);
    const candWeights = sub.strategyFn(paths);
    const evaluation = evaluatePairedSharpe(headWeights, candWeights, paths);

    if (!evaluation.accepted) {
      credits.push({
        submissionId: sub.submissionId,
        account: sub.account,
        receivedAtMs: sub.receivedAtMs,
        contentHash,
        duplicate: false,
        credited: false,
        classWeight: 0,
        evaluation,
        reason: evaluation.rejectionReason ?? "rejected",
      });
      continue;
    }

    if (sub.recheckPasses === false) {
      credits.push({
        submissionId: sub.submissionId,
        account: sub.account,
        receivedAtMs: sub.receivedAtMs,
        contentHash,
        duplicate: false,
        credited: false,
        classWeight: 0,
        evaluation,
        reason: "failed_final_recheck",
      });
      continue;
    }

    seenHashes.add(contentHash);
    const classWeight = classifyShrunkGain(evaluation.shrunkGain);
    currentHeadFn = sub.strategyFn;

    credits.push({
      submissionId: sub.submissionId,
      account: sub.account,
      receivedAtMs: sub.receivedAtMs,
      contentHash,
      duplicate: false,
      credited: true,
      classWeight,
      evaluation,
      reason: "credited",
    });

    const existing = accountMap.get(sub.account);
    if (existing) {
      existing.points += classWeight;
      existing.lastCreditedAtMs = Math.max(existing.lastCreditedAtMs, sub.receivedAtMs);
      existing.earliestReceiptMs = Math.min(existing.earliestReceiptMs, sub.receivedAtMs);
      existing.creditedSubmissions.push(sub.submissionId);
    } else {
      accountMap.set(sub.account, {
        account: sub.account,
        points: classWeight,
        lastCreditedAtMs: sub.receivedAtMs,
        earliestReceiptMs: sub.receivedAtMs,
        creditedSubmissions: [sub.submissionId],
        rank: 0,
      });
    }
  }

  const leaderboard = Array.from(accountMap.values())
    .filter((entry) => entry.points > 0)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (a.lastCreditedAtMs !== b.lastCreditedAtMs) {
        return a.lastCreditedAtMs - b.lastCreditedAtMs;
      }
      if (a.earliestReceiptMs !== b.earliestReceiptMs) {
        return a.earliestReceiptMs - b.earliestReceiptMs;
      }
      return a.account.localeCompare(b.account);
    })
    .map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));

  return { credits, leaderboard };
}

function buildBaselineStrategy(lookback: number, scale: number): (paths: number[][]) => number[][] {
  return (paths: number[][]) =>
    paths.map((path) =>
      path.map((_, idx) => {
        if (idx < lookback) return 0.2;
        let sum = 0;
        for (let k = idx - lookback; k < idx; k++) {
          sum += path[k];
        }
        const signal = sum / lookback;
        return Math.max(-1, Math.min(1, 0.25 + signal * scale));
      })
    );
}

export async function main(): Promise<void> {
  const deskEntry = createDeskEntry("sharpe-climb", "desk-sharpe-climb-20261210");
  const roundOpenMs = Date.parse("2026-12-10T00:00:00.000Z");
  const roundCloseMs = roundOpenMs + deskEntry.roundDurationHours * 3600 * 1000;

  const submissions: SubmissionRecord[] = [
    {
      submissionId: "pr-001",
      account: "So11111111111111111111111111111111111111112",
      receivedAtMs: roundOpenMs + 15 * 60 * 1000,
      files: { "strategy.ts": "export const mode = 'vol-scaled-momentum-v1';" },
      strategyFn: buildBaselineStrategy(4, 38),
    },
    {
      submissionId: "pr-002",
      account: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
      receivedAtMs: roundOpenMs + 45 * 60 * 1000,
      files: { "strategy.ts": "export const mode = 'vol-scaled-momentum-v1';" },
      strategyFn: buildBaselineStrategy(4, 38),
    },
    {
      submissionId: "pr-003",
      account: "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin",
      receivedAtMs: roundOpenMs + 120 * 60 * 1000,
      files: { "strategy.ts": "export const mode = 'adaptive-trend-v2';" },
      strategyFn: buildBaselineStrategy(8, 52),
    },
  ];

  const initialHead = (paths: number[][]): number[][] =>
    paths.map((path) => path.map(() => 0.2));

  const result = scoreDeskRound(submissions, initialHead, roundOpenMs, roundCloseMs);

  const output = {
    deskManifest: deskEntry,
    totalEvaluated: result.credits.length,
    credits: result.credits.map((c) => ({
      submissionId: c.submissionId,
      account: c.account,
      credited: c.credited,
      duplicate: c.duplicate,
      classWeight: c.classWeight,
      reason: c.reason,
      meanSharpeGain: c.evaluation ? Number(c.evaluation.meanSharpeGain.toFixed(6)) : null,
      tStatistic: c.evaluation ? Number(c.evaluation.tStatistic.toFixed(4)) : null,
    })),
    leaderboard: result.leaderboard,
  };

  console.log(JSON.stringify(output, null, 2));
}

const isDirectRun =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === "string" &&
  (process.argv[1].endsWith("main.ts") || process.argv[1].endsWith("main.js"));

if (isDirectRun) {
  main().catch((err) => {
    console.error("Execution failed:", err);
    process.exitCode = 1;
  });
}
