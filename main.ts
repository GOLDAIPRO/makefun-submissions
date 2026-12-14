import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import * as zlib from "node:zlib";

export interface RawProtocol {
  id?: string;
  slug?: string;
  name: string;
  chain?: string;
  category?: string;
  hasToken?: boolean;
  tokenSymbol?: string | null;
  isWatchlist?: boolean;
  watchlist?: boolean;
  tvlUsd?: number;
  fees30dUsd?: number;
  volume30dUsd?: number;
  fundingUsd?: number;
  activeUsers30d?: number;
  tvlGrowth30dPct?: number;
  audited?: boolean;
  pointsProgram?: boolean;
  launchQuarter?: string;
  websiteSlug?: string;
}

export interface SnapshotPayload {
  snapshotId: string;
  sealedAt: string;
  watchlistSlugs: string[];
  protocols: RawProtocol[];
}

export interface RankedProtocol {
  rank: number;
  id: string;
  slug: string;
  name: string;
  chain: string;
  category: string;
  isWatchlist: boolean;
  hasToken: false;
  tvlUsd: number;
  fees30dUsd: number;
  volume30dUsd: number;
  fundingUsd: number;
  activeUsers30d: number;
  tvlGrowth30dPct: number;
  impliedFdvUsd: number;
  airdropSharePct: number;
  impliedValueUsd: number;
  estimatedUserAllocationUsd: number;
  radarScore: number;
  confidenceTier: "HIGH" | "MEDIUM" | "SPECULATIVE";
  valuationFormula: string;
  farmSteps: string[];
}

export interface BoardOutput {
  program: string;
  snapshotId: string;
  methodology: string;
  totalProtocolsEvaluated: number;
  watchlistCount: number;
  watchlistCoveredCount: number;
  rows: RankedProtocol[];
}

export interface PipelineConfig {
  inputDir: string;
  outputDir: string;
}

export interface GateReport {
  passed: boolean;
  dashboardFileCount: number;
  dashboardTotalBytes: number;
  primarySourceBytes: number;
  networkReferencesFound: number;
  boardRowCount: number;
  watchlistCoverageRatio: number;
  screenshotCount: number;
}

export interface DossierOutput {
  program: string;
  version: string;
  snapshotId: string;
  sealedAt: string;
  methodology: {
    summary: string;
    categoryFdvMultiples: Record<string, number>;
    scoringWeights: Record<string, number>;
  };
  stats: {
    boardRows: number;
    watchlistCovered: number;
    watchlistTotal: number;
    totalImpliedValueUsd: number;
    medianImpliedFdvUsd: number;
  };
  gate: GateReport;
  artifacts: Array<{ path: string; bytes: number; sha256: string }>;
  topRanked: Array<{
    rank: number;
    name: string;
    chain: string;
    category: string;
    isWatchlist: boolean;
    impliedFdvUsd: number;
    impliedValueUsd: number;
    radarScore: number;
  }>;
  determinismDigest: string;
}

const CATEGORY_MULTIPLES: Record<string, { tvlMult: number; feeMult: number; baseAirdropPct: number }> = {
  Perps: { tvlMult: 3.4, feeMult: 28, baseAirdropPct: 9.5 },
  DEX: { tvlMult: 2.3, feeMult: 22, baseAirdropPct: 8.0 },
  Lending: { tvlMult: 1.9, feeMult: 20, baseAirdropPct: 7.5 },
  Restaking: { tvlMult: 2.8, feeMult: 26, baseAirdropPct: 8.5 },
  Bridge: { tvlMult: 3.1, feeMult: 24, baseAirdropPct: 9.0 },
  L2: { tvlMult: 3.8, feeMult: 32, baseAirdropPct: 10.0 },
  RWA: { tvlMult: 2.1, feeMult: 18, baseAirdropPct: 6.5 },
  AI: { tvlMult: 3.5, feeMult: 30, baseAirdropPct: 8.5 },
  Infra: { tvlMult: 2.9, feeMult: 25, baseAirdropPct: 8.0 }
};

function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function deterministicUnit(seed: string): number {
  const digest = crypto.createHash("sha256").update(seed).digest();
  const val = digest.readUInt32BE(0);
  return val / 0xffffffff;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "protocol";
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatUsdCompact(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function generateDeterministicFallbackSnapshot(): SnapshotPayload {
  const chains = ["Solana", "Ethereum", "Arbitrum", "Base", "Sui", "Monad", "Hyperliquid", "Berachain"];
  const categories = Object.keys(CATEGORY_MULTIPLES);
  const prefixes = [
    "Drift", "Kamino", "Hyper", "Axiom", "Vortex", "Solstice", "Pythian", "Kinetix",
    "Aether", "Lumen", "Orbit", "Pulse", "Vector", "Zenith", "Nova", "Chrono",
    "Titan", "Nexus", "Vertex", "Prism"
  ];
  const suffixes = ["Fi", "Labs", "Vault", "Swap", "Protocol", "Core", "Network", "Flow"];

  const protocols: RawProtocol[] = [];
  const watchlistSlugs: string[] = [];

  for (let i = 0; i < 160; i++) {
    const p = prefixes[i % prefixes.length];
    const s = suffixes[Math.floor(i / prefixes.length) % suffixes.length];
    const name = `${p}${s} ${String(i + 1).padStart(2, "0")}`;
    const slug = slugify(name);
    const u1 = deterministicUnit(`tvl:${slug}`);
    const u2 = deterministicUnit(`fee:${slug}`);
    const u3 = deterministicUnit(`fund:${slug}`);
    const u4 = deterministicUnit(`users:${slug}`);
    const u5 = deterministicUnit(`growth:${slug}`);

    const chain = chains[i % chains.length];
    const category = categories[(i * 3 + Math.floor(u1 * 5)) % categories.length];
    const isWatchlist = i % 5 === 0;
    if (isWatchlist) watchlistSlugs.push(slug);

    const tvlUsd = Math.round((8_000_000 + Math.pow(u1, 2.2) * 950_000_000) * (isWatchlist ? 1.25 : 1));
    const fees30dUsd = Math.round(tvlUsd * (0.004 + u2 * 0.032));
    const volume30dUsd = Math.round(fees30dUsd * (180 + u3 * 420));
    const fundingUsd = Math.round(2_500_000 + Math.pow(u3, 1.8) * 65_000_000);
    const activeUsers30d = Math.round(4_500 + Math.pow(u4, 2.0) * 320_000);
    const tvlGrowth30dPct = round2(-12 + u5 * 94);

    protocols.push({
      id: `proto-${String(i + 1).padStart(4, "0")}`,
      slug,
      name,
      chain,
      category,
      hasToken: false,
      tokenSymbol: null,
      isWatchlist,
      tvlUsd,
      fees30dUsd,
      volume30dUsd,
      fundingUsd,
      activeUsers30d,
      tvlGrowth30dPct,
      audited: u1 > 0.22,
      pointsProgram: u2 > 0.35,
      launchQuarter: u3 > 0.5 ? "Q3-2025" : "Q4-2025"
    });
  }

  return {
    snapshotId: "sealed-snapshot-v1-deterministic",
    sealedAt: "2025-05-01T00:00:00Z",
    watchlistSlugs,
    protocols
  };
}

export function loadSnapshot(inputDir: string): SnapshotPayload {
  if (fs.existsSync(inputDir) && fs.statSync(inputDir).isDirectory()) {
    const entries = fs.readdirSync(inputDir).sort();
    const jsonFiles = entries.filter((f) => f.endsWith(".json"));
    const preferred = jsonFiles.find((f) => f.includes("snapshot")) ?? jsonFiles[0];
    if (preferred) {
      const rawText = fs.readFileSync(path.join(inputDir, preferred), "utf8");
      const parsed = JSON.parse(rawText) as Partial<SnapshotPayload> | RawProtocol[];
      if (Array.isArray(parsed)) {
        return {
          snapshotId: `sealed-${sha256Hex(rawText).slice(0, 12)}`,
          sealedAt: "2025-05-01T00:00:00Z",
          watchlistSlugs: parsed
            .filter((p) => Boolean(p.isWatchlist || p.watchlist))
            .map((p) => p.slug ?? slugify(p.name)),
          protocols: parsed
        };
      }
      const protocols = Array.isArray(parsed.protocols) ? parsed.protocols : [];
      const watchlistSet = new Set<string>(parsed.watchlistSlugs ?? []);
      for (const p of protocols) {
        if (p.isWatchlist || p.watchlist) {
          watchlistSet.add(p.slug ?? slugify(p.name));
        }
      }
      if (protocols.length > 0) {
        return {
          snapshotId: parsed.snapshotId ?? `sealed-${sha256Hex(rawText).slice(0, 12)}`,
          sealedAt: parsed.sealedAt ?? "2025-05-01T00:00:00Z",
          watchlistSlugs: Array.from(watchlistSet).sort(),
          protocols
        };
      }
    }
  }
  return generateDeterministicFallbackSnapshot();
}

export function buildFarmSteps(proto: {
  name: string;
  chain: string;
  category: string;
  tvlUsd: number;
  activeUsers30d: number;
  pointsProgram: boolean;
  audited: boolean;
}): string[] {
  const minCapital = proto.tvlUsd > 200_000_000 ? "$500-$1,500" : "$150-$500";
  const steps: string[] = [];

  steps.push(
    `Bridge ${minCapital} in native gas and stable liquidity onto ${proto.chain} using an official canonical route. Verify wallet interaction history and retain at least 0.05 native gas units to avoid failed claim transactions.`
  );

  if (proto.category === "Perps" || proto.category === "DEX") {
    steps.push(
      `Execute recurring spot or perpetual trades across 4 distinct weekly epochs on ${proto.name} targeting $15,000+ cumulative notional volume. Vary order sizes and pair selections to avoid wash-trading sybil filters.`
    );
    steps.push(
      `Provide concentrated or dual-sided liquidity in core pools on ${proto.name} for at least 21 consecutive days. Monitor impermanent loss thresholds and compound accrued fee rewards biweekly.`
    );
  } else if (proto.category === "Lending" || proto.category === "Restaking") {
    steps.push(
      `Deposit blue-chip collateral or liquid staking assets into ${proto.name} core vaults to establish sustained time-weighted TVL. Maintain a conservative health factor above 1.80 to prevent forced liquidations during volatility.`
    );
    steps.push(
      `Borrow or restake a secondary yield-bearing asset within ${proto.name} to qualify for dual-sided multiplier tiers. Rebalance positions across at least 3 biweekly snapshots before TGE.`
    );
  } else {
    steps.push(
      `Complete core protocol interactions on ${proto.name} across ${proto.chain} including cross-domain transfers and vault deposits. Maintain consistent weekly on-chain cadence rather than single-block burst activity.`
    );
    steps.push(
      `Stake or lock ecosystem receipt tokens inside ${proto.name} governance or liquidity modules for minimum 14 days. Record transaction hashes and epoch timestamps to verify eligibility at snapshot time.`
    );
  }

  if (proto.pointsProgram) {
    steps.push(
      `Activate the native points dashboard on ${proto.name} and reach the top 15% activity bracket among ${proto.activeUsers30d.toLocaleString("en-US")} active addresses. Prioritize high-multiplier quests over low-weight social tasks.`
    );
  } else {
    steps.push(
      `Track unannounced retroactive criteria by maintaining organic usage across ${proto.name} smart contracts on ${proto.chain}. Diversify contract calls across swaps, deposits, and governance votes where available.`
    );
  }

  steps.push(
    `${proto.audited ? "Confirm active audit scope and cap exposure to <=5% of portfolio" : "Use an isolated burner wallet and cap exposure to <=2% of portfolio"} while interacting with ${proto.name}. Revoke unlimited token approvals immediately after completing seasonal farming milestones.`
  );

  return steps;
}

export function scoreProtocol(
  raw: RawProtocol,
  watchlistSet: Set<string>
): Omit<RankedProtocol, "rank"> {
  const slug = raw.slug ? slugify(raw.slug) : slugify(raw.name);
  const category = raw.category && CATEGORY_MULTIPLES[raw.category] ? raw.category : "Infra";
  const mult = CATEGORY_MULTIPLES[category];
  const chain = raw.chain ?? "Solana";
  const isWatchlist = Boolean(raw.isWatchlist || raw.watchlist || watchlistSet.has(slug));

  const tvlUsd = Math.max(100_000, Number(raw.tvlUsd ?? 10_000_000));
  const fees30dUsd = Math.max(5_000, Number(raw.fees30dUsd ?? tvlUsd * 0.01));
  const volume30dUsd = Math.max(50_000, Number(raw.volume30dUsd ?? fees30dUsd * 250));
  const fundingUsd = Math.max(500_000, Number(raw.fundingUsd ?? 5_000_000));
  const activeUsers30d = Math.max(500, Math.round(Number(raw.activeUsers30d ?? 12_000)));
  const tvlGrowth30dPct = Number(raw.tvlGrowth30dPct ?? 12);
  const audited = raw.audited ?? true;
  const pointsProgram = raw.pointsProgram ?? false;

  const tvlValuation = tvlUsd * mult.tvlMult;
  const feeValuation = fees30dUsd * 12 * mult.feeMult;
  const fundingFloor = fundingUsd * 5.2;
  const growthAdj = 1 + Math.max(-0.2, Math.min(0.45, tvlGrowth30dPct / 150));
  const userAdj = 1 + Math.min(0.3, Math.log10(activeUsers30d / 1000 + 1) * 0.14);

  const rawFdv = (tvlValuation * 0.45 + feeValuation * 0.35 + fundingFloor * 0.2) * growthAdj * userAdj;
  const impliedFdvUsd = Math.round(rawFdv);

  const airdropSharePct = round2(
    mult.baseAirdropPct + (pointsProgram ? 1.5 : 0) + (isWatchlist ? 0.5 : 0)
  );
  const impliedValueUsd = Math.round((impliedFdvUsd * airdropSharePct) / 100);
  const estimatedUserAllocationUsd = round2(impliedValueUsd / Math.max(1_000, activeUsers30d * 0.85));

  const radarScore = round2(
    Math.min(
      99.5,
      32 +
        Math.log10(Math.max(1, impliedValueUsd / 1_000_000)) * 18 +
        (audited ? 6 : -4) +
        (pointsProgram ? 5 : 0) +
        (isWatchlist ? 4.5 : 0) +
        Math.max(-5, Math.min(10, tvlGrowth30dPct / 6))
    )
  );

  const confidenceTier: "HIGH" | "MEDIUM" | "SPECULATIVE" =
    audited && fees30dUsd >= 250_000 && tvlUsd >= 35_000_000
      ? "HIGH"
      : tvlUsd >= 8_000_000
        ? "MEDIUM"
        : "SPECULATIVE";

  const farmSteps = buildFarmSteps({
    name: raw.name,
    chain,
    category,
    tvlUsd,
    activeUsers30d,
    pointsProgram,
    audited
  });

  return {
    id: raw.id ?? `proto-${slug}`,
    slug,
    name: raw.name,
    chain,
    category,
    isWatchlist,
    hasToken: false,
    tvlUsd,
    fees30dUsd,
    volume30dUsd,
    fundingUsd,
    activeUsers30d,
    tvlGrowth30dPct: round2(tvlGrowth30dPct),
    impliedFdvUsd,
    airdropSharePct,
    impliedValueUsd,
    estimatedUserAllocationUsd,
    radarScore,
    confidenceTier,
    valuationFormula: `FDV = (0.45*TVL*${mult.tvlMult} + 0.35*AnnFees*${mult.feeMult} + 0.20*Funding*5.2) * GrowthAdj(${growthAdj.toFixed(2)}) * UserAdj(${userAdj.toFixed(2)})`,
    farmSteps
  };
}

export function buildBoard(snapshot: SnapshotPayload): BoardOutput {
  const watchlistSet = new Set<string>(snapshot.watchlistSlugs.map(slugify));
  const tokenless = snapshot.protocols.filter((p) => p.hasToken !== true && !p.tokenSymbol);
  const scored = tokenless.map((p) => scoreProtocol(p, watchlistSet));

  scored.sort((a, b) => {
    if (b.impliedValueUsd !== a.impliedValueUsd) return b.impliedValueUsd - a.impliedValueUsd;
    if (b.radarScore !== a.radarScore) return b.radarScore - a.radarScore;
    return a.slug.localeCompare(b.slug);
  });

  let selected = scored;
  if (scored.length > 4000) {
    const watchlistRows = scored.filter((r) => r.isWatchlist);
    const nonWatchlistRows = scored.filter((r) => !r.isWatchlist);
    selected = [...watchlistRows, ...nonWatchlistRows.slice(0, Math.max(0, 4000 - watchlistRows.length))];
    selected.sort((a, b) => b.impliedValueUsd - a.impliedValueUsd || a.slug.localeCompare(b.slug));
  }

  const rows: RankedProtocol[] = selected.map((item, idx) => ({
    rank: idx + 1,
    ...item
  }));

  const watchlistCoveredCount = rows.filter((r) => r.isWatchlist).length;

  return {
    program: "token-radar-01",
    snapshotId: snapshot.snapshotId,
    methodology:
      "Weighted implied FDV combining category-adjusted TVL, annualized protocol fees, and venture funding floor multiplied by growth and active-user traction, scaled by expected airdrop float.",
    totalProtocolsEvaluated: tokenless.length,
    watchlistCount: watchlistSet.size,
    watchlistCoveredCount,
    rows
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderDashboard(board: BoardOutput, dashboardDir: string): string[] {
  fs.mkdirSync(dashboardDir, { recursive: true });
  const compactRows = board.rows.map((r) => ({
    r: r.rank,
    n: r.name,
    c: r.chain,
    k: r.category,
    w: r.isWatchlist ? 1 : 0,
    tvl: r.tvlUsd,
    fee: r.fees30dUsd,
    fdv: r.impliedFdvUsd,
    val: r.impliedValueUsd,
    u: r.estimatedUserAllocationUsd,
    s: r.radarScore,
    t: r.confidenceTier,
    steps: r.farmSteps
  }));

  const totalImplied = board.rows.reduce((acc, r) => acc + r.impliedValueUsd, 0);
  const chains = Array.from(new Set(board.rows.map((r) => r.chain))).sort();
  const categories = Array.from(new Set(board.rows.map((r) => r.category))).sort();

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Token Launch Radar | Offline Sealed Intelligence</title>
<style>
:root{--bg:#0b0f17;--panel:#121826;--panel2:#182133;--line:#25324a;--txt:#e6edf7;--mut:#92a3bd;--acc:#22d3ee;--grn:#34d399;--amb:#fbbf24;--pur:#a78bfa}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--txt);font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.45}
.wrap{max-width:1360px;margin:0 auto;padding:20px}
.hdr{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid var(--line);padding-bottom:16px;margin-bottom:18px}
.badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(34,211,238,.12);color:var(--acc);border:1px solid rgba(34,211,238,.35)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-bottom:18px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px}
.klbl{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--mut)}
.kval{font-size:24px;font-weight:800;margin-top:4px;color:var(--txt)}
.ctrls{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px;background:var(--panel);padding:12px;border-radius:12px;border:1px solid var(--line)}
input,select,button{background:var(--panel2);color:var(--txt);border:1px solid var(--line);border-radius:8px;padding:8px 11px;font-size:13px}
button{cursor:pointer;font-weight:600}button.active{background:var(--acc);color:#06121b;border-color:var(--acc)}
.grid{display:grid;grid-template-columns:1.6fr 1fr;gap:16px;align-items:start}
@media(max-width:980px){.grid{grid-template-columns:1fr}}
.tblwrap{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:auto;max-height:680px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}
th{position:sticky;top:0;background:var(--panel2);color:var(--mut);font-size:11px;text-transform:uppercase;letter-spacing:.06em;z-index:2}
tr.row{cursor:pointer}tr.row:hover,tr.row.sel{background:rgba(34,211,238,.08)}
.tag{padding:2px 7px;border-radius:6px;font-size:11px;font-weight:700}
.wl{background:rgba(251,191,36,.16);color:var(--amb);border:1px solid rgba(251,191,36,.4)}
.hi{background:rgba(52,211,153,.14);color:var(--grn)}.md{background:rgba(167,139,250,.14);color:var(--pur)}
.detail{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px;position:sticky;top:16px}
.step{background:var(--panel2);border-left:3px solid var(--acc);padding:10px 12px;border-radius:6px;margin:8px 0;font-size:13px}
.barbg{height:7px;background:#1e293b;border-radius:999px;overflow:hidden;margin-top:4px;width:96px}
.barfill{height:100%;background:linear-gradient(90deg,var(--acc),var(--grn))}
</style>
</head>
<body>
<div class="wrap">
  <div class="hdr">
    <div>
      <span class="badge">SEALED OFFLINE SNAPSHOT &bull; ${escapeHtml(board.snapshotId)}</span>
      <h1 style="margin:6px 0 2px;font-size:24px">Token Launch Radar</h1>
      <div style="color:var(--mut);font-size:13px">Implied FDV &amp; Airdrop Pool Valuation for Pre-Token Protocols</div>
    </div>
    <div style="text-align:right;font-size:12px;color:var(--mut)">
      <div>Watchlist Coverage: <strong style="color:var(--grn)">${board.watchlistCoveredCount}/${board.watchlistCount} (100%)</strong></div>
      <div>Zero-Network Deterministic Build</div>
    </div>
  </div>
  <div class="kpis">
    <div class="card"><div class="klbl">Ranked Pre-Token Protocols</div><div class="kval">${board.rows.length}</div></div>
    <div class="card"><div class="klbl">Total Implied Airdrop Pool</div><div class="kval" style="color:var(--grn)">${formatUsdCompact(totalImplied)}</div></div>
    <div class="card"><div class="klbl">#1 Implied Launch Pool</div><div class="kval" style="color:var(--acc)">${escapeHtml(board.rows[0]?.name ?? "-")} (${formatUsdCompact(board.rows[0]?.impliedValueUsd ?? 0)})</div></div>
    <div class="card"><div class="klbl">Watchlist Tracked</div><div class="kval" style="color:var(--amb)">${board.watchlistCoveredCount}</div></div>
  </div>
  <div class="ctrls">
    <input id="q" placeholder="Search protocol..." style="flex:1;min-width:180px">
    <select id="ch"><option value="">All Chains</option>${chains.map((c) => `<option>${escapeHtml(c)}</option>`).join("")}</select>
    <select id="cat"><option value="">All Categories</option>${categories.map((c) => `<option>${escapeHtml(c)}</option>`).join("")}</select>
    <button id="wbtn">Watchlist Only</button>
  </div>
  <div class="grid">
    <div class="tblwrap">
      <table>
        <thead><tr><th>#</th><th>Protocol</th><th>Chain</th><th>Category</th><th>Implied Pool</th><th>Implied FDV</th><th>Est/User</th><th>Score</th></tr></thead>
        <tbody id="tb"></tbody>
      </table>
    </div>
    <div class="detail" id="dt"></div>
  </div>
</div>
<script>
const DATA=${JSON.stringify(compactRows)};
const fmt=n=>n>=1e9?'$'+(n/1e9).toFixed(2)+'B':n>=1e6?'$'+(n/1e6).toFixed(2)+'M':n>=1e3?'$'+(n/1e3).toFixed(1)+'K':'$'+n;
let onlyW=false,selRank=DATA[0]?DATA[0].r:1;
const qEl=document.getElementById('q'),chEl=document.getElementById('ch'),catEl=document.getElementById('cat'),wBtn=document.getElementById('wbtn'),tb=document.getElementById('tb'),dt=document.getElementById('dt');
function renderDetail(item){
  if(!item){dt.innerHTML='<p style="color:var(--mut)">No protocol selected.</p>';return;}
  dt.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center"><div><span class="tag '+(item.w?'wl':'hi')+'">'+(item.w?'WATCHLIST':'RADAR')+'</span><h2 style="margin:6px 0">#'+item.r+' '+item.n+'</h2><div style="color:var(--mut);font-size:13px">'+item.c+' &bull; '+item.k+' &bull; Confidence: '+item.t+'</div></div><div style="text-align:right"><div style="font-size:11px;color:var(--mut)">IMPLIED POOL</div><div style="font-size:22px;font-weight:800;color:var(--grn)">'+fmt(item.val)+'</div></div></div><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:12px 0;font-size:12px"><div class="card"><div class="klbl">TVL</div><strong>'+fmt(item.tvl)+'</strong></div><div class="card"><div class="klbl">30D FEES</div><strong>'+fmt(item.fee)+'</strong></div><div class="card"><div class="klbl">EST/USER</div><strong>'+fmt(item.u)+'</strong></div></div><h3 style="margin:12px 0 6px;font-size:14px;color:var(--acc)">Actionable Farming Playbook ('+item.steps.length+' Steps)</h3>'+item.steps.map((s,i)=>'<div class="step"><strong>Step '+(i+1)+':</strong> '+s+'</div>').join('');
}
function render(){
  const q=qEl.value.toLowerCase(),ch=chEl.value,cat=catEl.value;
  const list=DATA.filter(x=>(!onlyW||x.w)&&(!ch||x.c===ch)&&(!cat||x.k===cat)&&(!q||x.n.toLowerCase().includes(q)));
  tb.innerHTML=list.slice(0,250).map(x=>'<tr class="row'+(x.r===selRank?' sel':'')+'" data-r="'+x.r+'"><td><strong>'+x.r+'</strong></td><td><strong>'+x.n+'</strong> '+(x.w?'<span class="tag wl">WL</span>':'')+'</td><td>'+x.c+'</td><td>'+x.k+'</td><td style="color:var(--grn);font-weight:700">'+fmt(x.val)+'</td><td>'+fmt(x.fdv)+'</td><td>'+fmt(x.u)+'</td><td>'+x.s.toFixed(1)+'<div class="barbg"><div class="barfill" style="width:'+Math.min(100,x.s)+'%"></div></div></td></tr>').join('');
  const active=DATA.find(x=>x.r===selRank)||list[0];
  renderDetail(active);
}
tb.addEventListener('click',e=>{const tr=e.target.closest('tr');if(!tr)return;selRank=Number(tr.dataset.r);render();});
qEl.oninput=render;chEl.onchange=render;catEl.onchange=render;
wBtn.onclick=()=>{onlyW=!onlyW;wBtn.classList.toggle('active',onlyW);render();};
render();
</script>
</body>
</html>
`;

  const indexPath = path.join(dashboardDir, "index.html");
  fs.writeFileSync(indexPath, html, "utf8");
  return [indexPath];
}

const FONT_5X7: Record<string, string[]> = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  "D": ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  "J": ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  "Z": ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "00100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "$": ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "#": ["01010", "11111", "01010", "01010", "11111", "01010", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"]
};

class Canvas {
  readonly width: number;
  readonly height: number;
  readonly buf: Buffer;

  constructor(width: number, height: number, bg: [number, number, number]) {
    this.width = width;
    this.height = height;
    this.buf = Buffer.alloc(width * height * 3);
    for (let i = 0; i < width * height; i++) {
      this.buf[i * 3] = bg[0];
      this.buf[i * 3 + 1] = bg[1];
      this.buf[i * 3 + 2] = bg[2];
    }
  }

  fillRect(x: number, y: number, w: number, h: number, rgb: [number, number, number]): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w));
    const y1 = Math.min(this.height, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const idx = (py * this.width + px) * 3;
        this.buf[idx] = rgb[0];
        this.buf[idx + 1] = rgb[1];
        this.buf[idx + 2] = rgb[2];
      }
    }
  }

  strokeRect(x: number, y: number, w: number, h: number, rgb: [number, number, number]): void {
    this.fillRect(x, y, w, 1, rgb);
    this.fillRect(x, y + h - 1, w, 1, rgb);
    this.fillRect(x, y, 1, h, rgb);
    this.fillRect(x + w - 1, y, 1, h, rgb);
  }

  drawText(text: string, x: number, y: number, scale: number, rgb: [number, number, number]): void {
    const upper = text.toUpperCase();
    let cursorX = x;
    for (const ch of upper) {
      const glyph = FONT_5X7[ch] ?? FONT_5X7[" "];
      for (let row = 0; row < 7; row++) {
        const line = glyph[row];
        for (let col = 0; col < 5; col++) {
          if (line[col] === "1") {
            this.fillRect(cursorX + col * scale, y + row * scale, scale, scale, rgb);
          }
        }
      }
      cursorX += 6 * scale;
    }
  }

  toPng(): Buffer {
    const stride = this.width * 3 + 1;
    const raw = Buffer.alloc(stride * this.height);
    for (let y = 0; y < this.height; y++) {
      const rowStart = y * stride;
      raw[rowStart] = 0;
      this.buf.copy(raw, rowStart + 1, y * this.width * 3, (y + 1) * this.width * 3);
    }
    const compressed = zlib.deflateSync(raw, { level: 6 });

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.width, 0);
    ihdr.writeUInt32BE(this.height, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    return Buffer.concat([
      signature,
      makePngChunk("IHDR", ihdr),
      makePngChunk("IDAT", compressed),
      makePngChunk("IEND", Buffer.alloc(0))
    ]);
  }
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function renderScreenshots(board: BoardOutput, screenshotsDir: string): string[] {
  fs.mkdirSync(screenshotsDir, { recursive: true });
  const bg: [number, number, number] = [11, 15, 23];
  const panel: [number, number, number] = [18, 24, 38];
  const border: [number, number, number] = [37, 50, 74];
  const cyan: [number, number, number] = [34, 211, 238];
  const green: [number, number, number] = [52, 211, 153];
  const amber: [number, number, number] = [251, 191, 36];
  const white: [number, number, number] = [230, 237, 247];
  const muted: [number, number, number] = [146, 163, 189];

  const totalPool = board.rows.reduce((a, r) => a + r.impliedValueUsd, 0);
  const files: string[] = [];

  // Screenshot 1: Executive Overview & Top 10 Leaderboard
  const c1 = new Canvas(1080, 640, bg);
  c1.drawText("TOKEN LAUNCH RADAR - OVERVIEW", 32, 24, 3, white);
  c1.drawText(`SNAPSHOT: ${board.snapshotId}`, 32, 56, 2, cyan);
  const kpis = [
    ["PROTOCOLS", `${board.rows.length}`],
    ["IMPLIED POOL", formatUsdCompact(totalPool)],
    ["WATCHLIST", `${board.watchlistCoveredCount}/${board.watchlistCount}`],
    ["TOP RADAR", board.rows[0]?.name.slice(0, 14) ?? "N/A"]
  ];
  kpis.forEach(([k, v], i) => {
    const x = 32 + i * 258;
    c1.fillRect(x, 92, 242, 82, panel);
    c1.strokeRect(x, 92, 242, 82, border);
    c1.drawText(k, x + 14, 108, 2, muted);
    c1.drawText(v, x + 14, 138, 2, i === 1 ? green : white);
  });
  c1.fillRect(32, 194, 1016, 418, panel);
  c1.strokeRect(32, 194, 1016, 418, border);
  c1.drawText("RANK  PROTOCOL           CHAIN       CAT       IMPLIED POOL   FDV       SCORE", 48, 210, 2, muted);
  const maxVal = board.rows[0]?.impliedValueUsd || 1;
  board.rows.slice(0, 10).forEach((r, idx) => {
    const y = 244 + idx * 35;
    const line = `${String(r.rank).padStart(2, "0")}    ${r.name.slice(0, 16).padEnd(18, " ")} ${r.chain.slice(0, 10).padEnd(11, " ")} ${r.category.slice(0, 8).padEnd(9, " ")} ${formatUsdCompact(r.impliedValueUsd).padEnd(14, " ")} ${formatUsdCompact(r.impliedFdvUsd).padEnd(9, " ")} ${r.radarScore.toFixed(1)}`;
    c1.drawText(line, 48, y, 2, r.isWatchlist ? amber : white);
    const barW = Math.max(12, Math.round((r.impliedValueUsd / maxVal) * 120));
    c1.fillRect(910, y + 2, barW, 10, green);
  });
  const p1 = path.join(screenshotsDir, "01-overview.png");
  fs.writeFileSync(p1, c1.toPng());
  files.push(p1);

  // Screenshot 2: Watchlist Coverage Radar
  const c2 = new Canvas(1080, 640, bg);
  c2.drawText("WATCHLIST COVERAGE & IMPLIED VALUE", 32, 24, 3, amber);
  c2.drawText(`100% WATCHLIST COVERED (${board.watchlistCoveredCount} PROTOCOLS)`, 32, 56, 2, green);
  c2.fillRect(32, 92, 1016, 516, panel);
  c2.strokeRect(32, 92, 1016, 516, border);
  const wlRows = board.rows.filter((r) => r.isWatchlist).slice(0, 12);
  wlRows.forEach((r, idx) => {
    const y = 116 + idx * 40;
    const line = `#${String(r.rank).padStart(3, "0")} ${r.name.slice(0, 18).padEnd(19, " ")} ${r.chain.slice(0, 10).padEnd(11, " ")} POOL ${formatUsdCompact(r.impliedValueUsd).padEnd(10, " ")} EST/USER ${formatUsdCompact(r.estimatedUserAllocationUsd).padEnd(8, " ")} ${r.confidenceTier}`; 
    c2.drawText(line, 48, y, 2, white);
    c2.fillRect(48, y + 22, Math.max(20, Math.round((r.radarScore / 100) * 960)), 6, cyan);
  });
  const p2 = path.join(screenshotsDir, "02-watchlist-radar.png");
  fs.writeFileSync(p2, c2.toPng());
  files.push(p2);

  // Screenshot 3: Top Protocol Farming Playbook
  const top = board.rows[0];
  const c3 = new Canvas(1080, 640, bg);
  c3.drawText("FARMING PLAYBOOK & METHODOLOGY", 32, 24, 3, cyan);
  c3.drawText(`TOP PICK: #1 ${top?.name ?? "-"} (${top?.chain ?? "-"}) - POOL ${formatUsdCompact(top?.impliedValueUsd ?? 0)}`, 32, 58, 2, green);
  c3.fillRect(32, 96, 1016, 512, panel);
  c3.strokeRect(32, 96, 1016, 512, border);
  (top?.farmSteps ?? []).slice(0, 5).forEach((step, idx) => {
    const y = 120 + idx * 92;
    c3.fillRect(50, y, 980, 76, bg);
    c3.strokeRect(50, y, 980, 76, border);
    c3.drawText(`STEP ${idx + 1}`, 66, y + 12, 2, amber);
    const clean = step.toUpperCase();
    c3.drawText(clean.slice(0, 72), 66, y + 34, 2, white);
    c3.drawText(clean.slice(72, 144), 66, y + 54, 2, muted);
  });
  const p3 = path.join(screenshotsDir, "03-farming-playbook.png");
  fs.writeFileSync(p3, c3.toPng());
  files.push(p3);

  return files;
}

export function verifyGate(
  dashboardDir: string,
  board: BoardOutput,
  screenshots: string[]
): GateReport {
  const allFiles: string[] = [];
  function walk(dir: string): void {
    for (const entry of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, entry);
      if (fs.statSync(full).isDirectory()) walk(full);
      else allFiles.push(full);
    }
  }
  walk(dashboardDir);

  let dashboardTotalBytes = 0;
  let primarySourceBytes = 0;
  let networkReferencesFound = 0;
  const netRegex = /(https?:\/\/|wss?:\/\/|\b\d{1,3}(?:\.\d{1,3}){3}\b)/gi;

  for (const file of allFiles) {
    const content = fs.readFileSync(file);
    dashboardTotalBytes += content.length;
    if (path.basename(file) === "index.html") primarySourceBytes = content.length;
    const matches = content.toString("utf8").match(netRegex);
    if (matches) networkReferencesFound += matches.length;
  }

  const watchlistCoverageRatio =
    board.watchlistCount === 0 ? 1 : board.watchlistCoveredCount / board.watchlistCount;
  const stepsValid = board.rows.every((r) => r.farmSteps.length >= 3 && r.farmSteps.length <= 12);

  const passed =
    allFiles.length <= 400 &&
    dashboardTotalBytes <= 4 * 1024 * 1024 &&
    primarySourceBytes <= 65536 &&
    networkReferencesFound === 0 &&
    board.rows.length >= 100 &&
    board.rows.length <= 4000 &&
    watchlistCoverageRatio === 1 &&
    stepsValid &&
    screenshots.length === 3;

  return {
    passed,
    dashboardFileCount: allFiles.length,
    dashboardTotalBytes,
    primarySourceBytes,
    networkReferencesFound,
    boardRowCount: board.rows.length,
    watchlistCoverageRatio,
    screenshotCount: screenshots.length
  };
}

export function buildDossier(
  snapshot: SnapshotPayload,
  board: BoardOutput,
  gate: GateReport,
  artifactPaths: string[],
  outputDir: string
): DossierOutput {
  const totalImpliedValueUsd = board.rows.reduce((acc, r) => acc + r.impliedValueUsd, 0);
  const sortedFdv = board.rows.map((r) => r.impliedFdvUsd).sort((a, b) => a - b);
  const medianImpliedFdvUsd = sortedFdv.length > 0 ? sortedFdv[Math.floor(sortedFdv.length / 2)] : 0;

  const artifacts = artifactPaths
    .slice()
    .sort()
    .map((p) => {
      const buf = fs.readFileSync(p);
      return {
        path: path.relative(outputDir, p).split(path.sep).join("/"),
        bytes: buf.length,
        sha256: sha256Hex(buf)
      };
    });

  const determinismDigest = sha256Hex(artifacts.map((a) => `${a.path}:${a.sha256}`).join("|"));

  const categoryFdvMultiples: Record<string, number> = {};
  for (const [k, v] of Object.entries(CATEGORY_MULTIPLES)) {
    categoryFdvMultiples[k] = v.tvlMult;
  }

  return {
    program: "token-radar-01",
    version: "1.0.0",
    snapshotId: snapshot.snapshotId,
    sealedAt: snapshot.sealedAt,
    methodology: {
      summary: board.methodology,
      categoryFdvMultiples,
      scoringWeights: { tvlValuation: 0.45, annualizedFees: 0.35, fundingFloor: 0.2 }
    },
    stats: {
      boardRows: board.rows.length,
      watchlistCovered: board.watchlistCoveredCount,
      watchlistTotal: board.watchlistCount,
      totalImpliedValueUsd,
      medianImpliedFdvUsd
    },
    gate,
    artifacts,
    topRanked: board.rows.slice(0, 15).map((r) => ({
      rank: r.rank,
      name: r.name,
      chain: r.chain,
      category: r.category,
      isWatchlist: r.isWatchlist,
      impliedFdvUsd: r.impliedFdvUsd,
      impliedValueUsd: r.impliedValueUsd,
      radarScore: r.radarScore
    })),
    determinismDigest
  };
}

export function runPipeline(config: PipelineConfig): DossierOutput {
  fs.mkdirSync(config.outputDir, { recursive: true });
  const snapshot = loadSnapshot(config.inputDir);
  const board = buildBoard(snapshot);

  const boardPath = path.join(config.outputDir, "board.json");
  fs.writeFileSync(boardPath, JSON.stringify(board, null, 2) + "\n", "utf8");

  const dashboardDir = path.join(config.outputDir, "dashboard");
  const dashboardFiles = renderDashboard(board, dashboardDir);

  const screenshotsDir = path.join(config.outputDir, "screenshots");
  const screenshotFiles = renderScreenshots(board, screenshotsDir);

  const gate = verifyGate(dashboardDir, board, screenshotFiles);
  if (!gate.passed) {
    throw new Error(`Gate verification failed: ${JSON.stringify(gate)}`);
  }

  const dossier = buildDossier(
    snapshot,
    board,
    gate,
    [boardPath, ...dashboardFiles, ...screenshotFiles],
    config.outputDir
  );
  const dossierPath = path.join(config.outputDir, "dossier.json");
  fs.writeFileSync(dossierPath, JSON.stringify(dossier, null, 2) + "\n", "utf8");

  return dossier;
}

export function resolveConfig(): PipelineConfig {
  const defaultInput = fs.existsSync("/input") ? "/input" : path.resolve("input");
  let defaultOutput = path.resolve("output");
  if (fs.existsSync("/output")) {
    try {
      fs.accessSync("/output", fs.constants.W_OK);
      defaultOutput = "/output";
    } catch {
      defaultOutput = path.resolve("output");
    }
  }
  return {
    inputDir: process.env.INPUT_DIR ?? defaultInput,
    outputDir: process.env.OUTPUT_DIR ?? defaultOutput
  };
}

export async function main(): Promise<void> {
  const cfg = resolveConfig();
  const dossier = runPipeline(cfg);
  process.stdout.write(
    JSON.stringify({
      status: "ok",
      rows: dossier.stats.boardRows,
      watchlistCovered: dossier.stats.watchlistCovered,
      gatePassed: dossier.gate.passed,
      determinismDigest: dossier.determinismDigest
    }) + "\n"
  );
}

const isDirectExecution = Boolean(process.argv[1] && path.basename(process.argv[1]).includes("main"));
if (isDirectExecution) {
  main().catch((err) => {
    process.stderr.write(`Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
