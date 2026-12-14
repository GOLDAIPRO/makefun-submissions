import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";

export interface DeskEntry {
  campaign: string;
}

export interface RoundConfig {
  slug: string;
  harness: "desk/v1";
  campaign: string;
  opaReferenceVersion: string;
  openingIso: string;
  deadlineIso: string;
  maxPlaces: number;
  prizePoolUsdc: number;
}

export interface LeafSpec {
  id: string;
  groupId?: string;
  weight: number;
  parents: string[];
  ownFiles: string[];
}

export interface LeafGroupSpec {
  id: string;
  weight: number;
  leafIds: string[];
}

export interface SubmissionRecord {
  id: string;
  account: string;
  leafId: string;
  receiptMs: number;
  modifiedFiles: string[];
  hiddenCasesPassed: boolean;
  headCasesRegressionFree: boolean;
  qualityGatePassed: boolean;
  finalRecheckStatus: "accepted" | "failed" | "pending";
}

export interface EvaluationContext {
  openingMs: number;
  deadlineMs: number;
  sharedCoreFiles: string[];
  preLandedLeafIds: string[];
  leaves: LeafSpec[];
  leafGroups?: LeafGroupSpec[];
}

export interface AccountStanding {
  rank: number;
  account: string;
  points: number;
  creditedLeaves: string[];
  creditedGroups: string[];
  reachedPointsAtMs: number;
  earliestReceiptMs: number;
}

export interface EvaluationReport {
  campaign: string;
  deskEntry: DeskEntry;
  creditedLeafOwners: Record<string, string>;
  creditedGroupOwners: Record<string, string>;
  rejectedSubmissionReasons: Record<string, string>;
  standings: AccountStanding[];
  digestSha256: string;
}

export const ROUND_CONFIG: RoundConfig = {
  slug: "desk-spec-rego-20261211",
  harness: "desk/v1",
  campaign: "spec-rego",
  opaReferenceVersion: "v1.23.0",
  openingIso: "2026-12-11T00:00:00.000Z",
  deadlineIso: "2026-12-18T00:00:00.000Z",
  maxPlaces: 50,
  prizePoolUsdc: 250
};

export function buildDeskJson(campaign: string = ROUND_CONFIG.campaign): DeskEntry {
  const normalized = campaign.trim();
  if (!normalized) {
    throw new Error("Campaign name must be a non-empty string.");
  }
  return { campaign: normalized };
}

export function serializeDeskJson(entry: DeskEntry): string {
  return JSON.stringify(entry, null, 2) + "\n";
}

export function computeCanonicalSha256(payload: unknown): string {
  const canonical = JSON.stringify(payload);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function hasOnlyAllowedFiles(
  modifiedFiles: string[],
  ownFiles: string[],
  sharedCoreFiles: Set<string>
): boolean {
  if (modifiedFiles.length === 0) {
    return false;
  }
  const allowed = new Set<string>(ownFiles);
  for (const file of modifiedFiles) {
    if (!allowed.has(file) && !sharedCoreFiles.has(file)) {
      return false;
    }
  }
  return true;
}

export function evaluateDeskRound(
  context: EvaluationContext,
  submissions: SubmissionRecord[],
  campaign: string = ROUND_CONFIG.campaign
): EvaluationReport {
  const deskEntry = buildDeskJson(campaign);
  const leafMap = new Map<string, LeafSpec>();
  for (const leaf of context.leaves) {
    leafMap.set(leaf.id, leaf);
  }

  const groupMap = new Map<string, LeafGroupSpec>();
  for (const group of context.leafGroups ?? []) {
    groupMap.set(group.id, group);
  }

  const sharedCoreSet = new Set<string>(context.sharedCoreFiles);
  const landedLeaves = new Set<string>(context.preLandedLeafIds);
  const creditedLeafOwners: Record<string, string> = {};
  const creditedGroupOwners: Record<string, string> = {};
  const rejectedSubmissionReasons: Record<string, string> = {};

  interface MutableAccountState {
    account: string;
    points: number;
    creditedLeaves: string[];
    creditedGroups: string[];
    reachedPointsAtMs: number;
    earliestReceiptMs: number;
  }

  const accountStates = new Map<string, MutableAccountState>();

  const getOrCreateAccount = (account: string, receiptMs: number): MutableAccountState => {
    let state = accountStates.get(account);
    if (!state) {
      state = {
        account,
        points: 0,
        creditedLeaves: [],
        creditedGroups: [],
        reachedPointsAtMs: 0,
        earliestReceiptMs: receiptMs
      };
      accountStates.set(account, state);
    } else if (receiptMs < state.earliestReceiptMs) {
      state.earliestReceiptMs = receiptMs;
    }
    return state;
  };

  const orderedSubmissions = [...submissions].sort((a, b) => {
    if (a.receiptMs !== b.receiptMs) {
      return a.receiptMs - b.receiptMs;
    }
    return a.id.localeCompare(b.id);
  });

  for (const sub of orderedSubmissions) {
    if (sub.receiptMs < context.openingMs || sub.receiptMs > context.deadlineMs) {
      rejectedSubmissionReasons[sub.id] = "outside_round_window";
      continue;
    }

    const leaf = leafMap.get(sub.leafId);
    if (!leaf) {
      rejectedSubmissionReasons[sub.id] = "unknown_leaf";
      continue;
    }

    if (creditedLeafOwners[leaf.id]) {
      rejectedSubmissionReasons[sub.id] = "duplicate_leaf_credit";
      continue;
    }

    const parentsReady = leaf.parents.every((parentId) => landedLeaves.has(parentId));
    if (!parentsReady) {
      rejectedSubmissionReasons[sub.id] = "unlanded_parent_leaf";
      continue;
    }

    if (!hasOnlyAllowedFiles(sub.modifiedFiles, leaf.ownFiles, sharedCoreSet)) {
      rejectedSubmissionReasons[sub.id] = "disallowed_file_scope";
      continue;
    }

    if (!sub.hiddenCasesPassed || !sub.headCasesRegressionFree || !sub.qualityGatePassed) {
      rejectedSubmissionReasons[sub.id] = "failed_opa_or_quality_gate";
      continue;
    }

    if (sub.finalRecheckStatus !== "accepted") {
      rejectedSubmissionReasons[sub.id] = "final_recheck_not_accepted";
      continue;
    }

    landedLeaves.add(leaf.id);
    creditedLeafOwners[leaf.id] = sub.account;

    const accState = getOrCreateAccount(sub.account, sub.receiptMs);
    accState.points += leaf.weight;
    accState.creditedLeaves.push(leaf.id);
    if (sub.receiptMs > accState.reachedPointsAtMs) {
      accState.reachedPointsAtMs = sub.receiptMs;
    }

    if (leaf.groupId) {
      const group = groupMap.get(leaf.groupId);
      if (group && !creditedGroupOwners[group.id]) {
        const allGroupLanded = group.leafIds.every((id) => landedLeaves.has(id));
        if (allGroupLanded) {
          creditedGroupOwners[group.id] = sub.account;
          accState.points += group.weight;
          accState.creditedGroups.push(group.id);
          if (sub.receiptMs > accState.reachedPointsAtMs) {
            accState.reachedPointsAtMs = sub.receiptMs;
          }
        }
      }
    }
  }

  const rankedAccounts = [...accountStates.values()]
    .filter((entry) => entry.points > 0)
    .sort((a, b) => {
      if (b.points !== a.points) {
        return b.points - a.points;
      }
      if (a.reachedPointsAtMs !== b.reachedPointsAtMs) {
        return a.reachedPointsAtMs - b.reachedPointsAtMs;
      }
      if (a.earliestReceiptMs !== b.earliestReceiptMs) {
        return a.earliestReceiptMs - b.earliestReceiptMs;
      }
      return a.account.localeCompare(b.account);
    })
    .slice(0, ROUND_CONFIG.maxPlaces);

  const standings: AccountStanding[] = rankedAccounts.map((entry, index) => ({
    rank: index + 1,
    account: entry.account,
    points: entry.points,
    creditedLeaves: entry.creditedLeaves,
    creditedGroups: entry.creditedGroups,
    reachedPointsAtMs: entry.reachedPointsAtMs,
    earliestReceiptMs: entry.earliestReceiptMs
  }));

  const corePayload = {
    campaign: deskEntry.campaign,
    creditedLeafOwners,
    creditedGroupOwners,
    standings
  };

  return {
    campaign: deskEntry.campaign,
    deskEntry,
    creditedLeafOwners,
    creditedGroupOwners,
    rejectedSubmissionReasons,
    standings,
    digestSha256: computeCanonicalSha256(corePayload)
  };
}

export function runSelfVerification(): EvaluationReport {
  const openingMs = Date.parse(ROUND_CONFIG.openingIso);
  const deadlineMs = Date.parse(ROUND_CONFIG.deadlineIso);

  const context: EvaluationContext = {
    openingMs,
    deadlineMs,
    sharedCoreFiles: ["src/core/ast.js", "src/core/value.js"],
    preLandedLeafIds: ["leaf-lexer"],
    leaves: [
      {
        id: "leaf-lexer",
        weight: 10,
        parents: [],
        ownFiles: ["src/lexer/tokens.js"]
      },
      {
        id: "leaf-parser-expr",
        groupId: "group-parser",
        weight: 20,
        parents: ["leaf-lexer"],
        ownFiles: ["src/parser/expr.js"]
      },
      {
        id: "leaf-parser-rule",
        groupId: "group-parser",
        weight: 25,
        parents: ["leaf-parser-expr"],
        ownFiles: ["src/parser/rule.js"]
      },
      {
        id: "leaf-eval-comprehensions",
        weight: 45,
        parents: ["leaf-parser-rule"],
        ownFiles: ["src/eval/comprehensions.js"]
      }
    ],
    leafGroups: [
      {
        id: "group-parser",
        weight: 15,
        leafIds: ["leaf-parser-expr", "leaf-parser-rule"]
      }
    ]
  };

  const submissions: SubmissionRecord[] = [
    {
      id: "sub-01",
      account: "acct_alpha",
      leafId: "leaf-parser-expr",
      receiptMs: openingMs + 60_000,
      modifiedFiles: ["src/parser/expr.js", "src/core/ast.js"],
      hiddenCasesPassed: true,
      headCasesRegressionFree: true,
      qualityGatePassed: true,
      finalRecheckStatus: "accepted"
    },
    {
      id: "sub-02",
      account: "acct_beta",
      leafId: "leaf-parser-expr",
      receiptMs: openingMs + 90_000,
      modifiedFiles: ["src/parser/expr.js"],
      hiddenCasesPassed: true,
      headCasesRegressionFree: true,
      qualityGatePassed: true,
      finalRecheckStatus: "accepted"
    },
    {
      id: "sub-03",
      account: "acct_gamma",
      leafId: "leaf-parser-rule",
      receiptMs: openingMs + 120_000,
      modifiedFiles: ["src/parser/rule.js"],
      hiddenCasesPassed: true,
      headCasesRegressionFree: false,
      qualityGatePassed: true,
      finalRecheckStatus: "accepted"
    },
    {
      id: "sub-04",
      account: "acct_beta",
      leafId: "leaf-parser-rule",
      receiptMs: openingMs + 180_000,
      modifiedFiles: ["src/parser/rule.js", "src/core/value.js"],
      hiddenCasesPassed: true,
      headCasesRegressionFree: true,
      qualityGatePassed: true,
      finalRecheckStatus: "accepted"
    },
    {
      id: "sub-05",
      account: "acct_alpha",
      leafId: "leaf-eval-comprehensions",
      receiptMs: openingMs + 240_000,
      modifiedFiles: ["src/eval/comprehensions.js"],
      hiddenCasesPassed: true,
      headCasesRegressionFree: true,
      qualityGatePassed: true,
      finalRecheckStatus: "pending"
    }
  ];

  return evaluateDeskRound(context, submissions);
}

export async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const deskEntry = buildDeskJson(ROUND_CONFIG.campaign);
  const deskJsonString = serializeDeskJson(deskEntry);

  if (args.includes("--emit-desk")) {
    await writeFile("DESK.json", deskJsonString, "utf8");
  }

  const report = runSelfVerification();
  const output = {
    round: ROUND_CONFIG.slug,
    harness: ROUND_CONFIG.harness,
    opaReference: ROUND_CONFIG.opaReferenceVersion,
    deskJson: deskEntry,
    selfVerification: {
      standings: report.standings,
      rejectedSubmissionReasons: report.rejectedSubmissionReasons,
      digestSha256: report.digestSha256
    }
  };

  process.stdout.write(JSON.stringify(output, null, 2) + "\n");
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith("main.ts");

if (isDirectExecution) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Fatal error: ${message}\n`);
    process.exitCode = 1;
  });
}
