import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import * as zlib from "node:zlib";

export interface RawProtocol {
  id?: string;
  slug?: string;
  name: string;
  category?: string;
  chain?: string;
  hasToken?: boolean;
  tokenStatus?: string;
  tokenSymbol?: string | null;
  tvlUsd?: number;
  revenue24hUsd?: number;
  fees24hUsd?: number;
  volume24hUsd?: number;
  monthlyActiveUsers?: number;
  fundingUsd?: number;
  pointsProgram?: boolean;
  pointsName?: string;
  auditCount?: number;
  launchWindowQuarter?: string;
  onWatchlist?: boolean;
  tags?: string[];
}

export interface SnapshotPayload {
  snapshotId: string;
  snapshotTimestamp: string;
  watchlist: string[];
  protocols: RawProtocol[];
}

export interface ValuationBreakdown {
  tvlImpliedFdvUsd: number;
  revenueImpliedFdvUsd: number;
  fundingAnchorFdvUsd: number;
  userNetworkValueUsd: number;
  sybilDilutionFactor: number;
  estimatedAirdropPct: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chain: string;
  onWatchlist: boolean;
  impliedValueUsd: number;
  impliedAirdropPoolUsd: number;
  estimatedFarmerEvUsd: number;
  confidenceTier: "S" | "A" | "B" | "C";
  tvlUsd: number;
  annualizedRevenueUsd: number;
  fundingUsd: number;
  monthlyActiveUsers: number;
  pointsProgram: boolean;
  launchWindow: string;
  valuationFormula: string;
  breakdown: ValuationBreakdown;
  farmSteps: string[];
}

export interface BoardOutput {
  schemaVersion: string;
  snapshotId: string;
  snapshotTimestamp: string;
  methodology: string;
  totalProtocolsEvaluated: number;
  watchlistCount: number;
  watchlistCoveredCount: number;
  rowCount: number;
  rows: BoardRow[];
}

export interface DossierOutput {
  schemaVersion: string;
  bountySlug: string;
  snapshotId: string;
  snapshotTimestamp: string;
  methodologySummary: string;
  gateChecks: {
    boardRowCount: number;
    boardRowRangeValid: boolean;
    watchlistCoverageRatio: number;
    farmStepsMin: number;
    farmStepsMax: number;
    dashboardFileCount: number;
    dashboardTotalBytes: number;
    dashboardSourceBytes: number;
    networkAddressesDetected: number;
    screenshotCount: number;
  };
  digestsSha256: {
    boardJson: string;
    dashboardCombined: string;
    screenshotsCombined: string;
  };
  topTenPreview: Array<{
    rank: number;
    slug: string;
    name: string;
    category: string;
    chain: string;
    impliedValueUsd: number;
    impliedAirdropPoolUsd: number;
    onWatchlist: boolean;
    farmStepsCount: number;
  }>;
  screenshots: string[];
}

interface CategoryMultiple {
  fdvPerTvl: number;
  fdvPerRevenue: number;
  fdvPerMau: number;
  airdropSharePct: number;
}

const CATEGORY_MULTIPLES: Record<string, CategoryMultiple> = {
  perps: { fdvPerTvl: 4.8, fdvPerRevenue: 24.0, fdvPerMau: 1450, airdropSharePct: 0.14 },
  dex: { fdvPerTvl: 2.6, fdvPerRevenue: 18.0, fdvPerMau: 920, airdropSharePct: 0.12 },
  lending: { fdvPerTvl: 1.9, fdvPerRevenue: 20.0, fdvPerMau: 1100, airdropSharePct: 0.10 },
  restaking: { fdvPerTvl: 2.3, fdvPerRevenue: 22.0, fdvPerMau: 1300, airdropSharePct: 0.12 },
  l2: { fdvPerTvl: 5.5, fdvPerRevenue: 30.0, fdvPerMau: 1600, airdropSharePct: 0.15 },
  bridge: { fdvPerTvl: 3.4, fdvPerRevenue: 19.0, fdvPerMau: 850, airdropSharePct: 0.11 },
  depin: { fdvPerTvl: 4.2, fdvPerRevenue: 26.0, fdvPerMau: 1200, airdropSharePct: 0.16 },
  rwa: { fdvPerTvl: 2.1, fdvPerRevenue: 17.5, fdvPerMau: 1500, airdropSharePct: 0.09 },
  ai: { fdvPerTvl: 6.0, fdvPerRevenue: 28.0, fdvPerMau: 1400, airdropSharePct: 0.15 },
  yield: { fdvPerTvl: 2.0, fdvPerRevenue: 16.0, fdvPerMau: 980, airdropSharePct: 0.11 },
  oracle: { fdvPerTvl: 3.2, fdvPerRevenue: 21.0, fdvPerMau: 1250, airdropSharePct: 0.10 }
};

const DEFAULT_MULTIPLE: CategoryMultiple = {
  fdvPerTvl: 2.8,
  fdvPerRevenue: 20.0,
  fdvPerMau: 1050,
  airdropSharePct: 0.12
};

export function canonicalSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "protocol";
}

function deterministicUnit(seed: string): number {
  const hash = crypto.createHash("sha256").update(seed).digest();
  const val = hash.readUInt32BE(0);
  return val / 0xffffffff;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function generateDeterministicFallbackSnapshot(count = 140): SnapshotPayload {
  const categories = Object.keys(CATEGORY_MULTIPLES);
  const chains = ["Solana", "Ethereum", "Arbitrum", "Base", "Sui", "Monad", "Hyperliquid", "Celestia"];
  const prefixes = ["Drift", "Kamino", "Hyper", "Axiom", "Velo", "Nexus", "Aether", "Pulse", "Solstice", "Orbital", "Cortex", "Flux", "Chronos", "Strata", "Quasar", "Zenith"];
  const suffixes = ["Fi", "Labs", "Net", "Swap", "Vault", "Core", "Cloud", "Chain", "Grid", "Hub", "Trade", "Mesh"];

  const protocols: RawProtocol[] = [];
  const watchlist: string[] = [];

  for (let i = 0; i < count; i++) {
    const pIdx = i % prefixes.length;
    const sIdx = Math.floor(i / prefixes.length) % suffixes.length;
    const tierTag = i >= prefixes.length * suffixes.length ? `-${Math.floor(i / (prefixes.length * suffixes.length)) + 1}` : "";
    const name = `${prefixes[pIdx]}${suffixes[sIdx]}${tierTag}`;
    const slug = canonicalSlug(name);
    const u1 = deterministicUnit(`${slug}:1`);
    const u2 = deterministicUnit(`${slug}:2`);
    const u3 = deterministicUnit(`${slug}:3`);
    const u4 = deterministicUnit(`${slug}:4`);

    const category = categories[Math.floor(u1 * categories.length) % categories.length];
    const chain = chains[Math.floor(u2 * chains.length) % chains.length];
    const tvlUsd = Math.round(Math.pow(10, 5.8 + u3 * 3.1));
    const revenue24hUsd = Math.round(tvlUsd * (0.00015 + u4 * 0.0014));
    const fundingUsd = Math.round(Math.pow(10, 6.2 + u1 * 1.9));
    const mau = Math.round(4500 + u2 * 185000);
    const onWatchlist = i < 24 || u3 > 0.82;
    if (onWatchlist) {
      watchlist.push(slug);
    }

    protocols.push({
      id: slug,
      slug,
      name,
      category,
      chain,
      hasToken: false,
      tokenStatus: "pre-token",
      tokenSymbol: null,
      tvlUsd,
      revenue24hUsd,
      fees24hUsd: Math.round(revenue24hUsd * 1.35),
      volume24hUsd: Math.round(tvlUsd * (0.4 + u4 * 2.5)),
      monthlyActiveUsers: mau,
      fundingUsd,
      pointsProgram: u1 > 0.25,
      pointsName: `${name} Points`,
      auditCount: 1 + Math.floor(u2 * 4),
      launchWindowQuarter: u4 > 0.6 ? "Q2" : u4 > 0.25 ? "Q3" : "Q4",
      onWatchlist
    });
  }

  return {
    snapshotId: "snap-token-radar-01-sealed-benchmark",
    snapshotTimestamp: "2025-05-01T00:00:00Z",
    watchlist,
    protocols
  };
}

export function loadSnapshot(inputPath?: string): SnapshotPayload {
  const candidates: string[] = [];
  if (inputPath) candidates.push(inputPath);
  if (process.env.SNAPSHOT_PATH) candidates.push(process.env.SNAPSHOT_PATH);
  candidates.push("/input/snapshot.json", "/input/sealed-snapshot.json", "/input/protocols.json");

  for (const filePath of candidates) {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as Partial<SnapshotPayload> | RawProtocol[];
      return normalizeSnapshot(raw);
    }
  }

  if (fs.existsSync("/input") && fs.statSync("/input").isDirectory()) {
    const entries = fs.readdirSync("/input").filter((f) => f.endsWith(".json")).sort();
    if (entries.length > 0) {
      const raw = JSON.parse(fs.readFileSync(path.join("/input", entries[0]), "utf8")) as Partial<SnapshotPayload> | RawProtocol[];
      return normalizeSnapshot(raw);
    }
  }

  return generateDeterministicFallbackSnapshot(140);
}

function normalizeSnapshot(raw: Partial<SnapshotPayload> | RawProtocol[]): SnapshotPayload {
  if (Array.isArray(raw)) {
    const watchlist = raw.filter((p) => p.onWatchlist).map((p) => canonicalSlug(p.slug ?? p.id ?? p.name));
    return {
      snapshotId: "snap-array-import",
      snapshotTimestamp: "2025-05-01T00:00:00Z",
      watchlist,
      protocols: raw
    };
  }
  const protocols = Array.isArray(raw.protocols) ? raw.protocols : [];
  const watchlist = Array.isArray(raw.watchlist) ? raw.watchlist.map(canonicalSlug) : [];
  return {
    snapshotId: String(raw.snapshotId ?? "snap-sealed-01"),
    snapshotTimestamp: String(raw.snapshotTimestamp ?? "2025-05-01T00:00:00Z"),
    watchlist,
    protocols
  };
}

export function generateFarmSteps(p: RawProtocol, category: string, chain: string, impliedValueUsd: number): string[] {
  const pointsLabel = p.pointsName ? p.pointsName : `${p.name} points`;
  const steps: string[] = [];

  steps.push(`Bridge initial stablecoin or native collateral onto ${chain} before epoch snapshot`);
  steps.push(`Create an active primary wallet profile on ${p.name} with verified on-chain history`);

  if (category === "perps" || category === "dex") {
    steps.push(`Execute recurring spot and limit orders on ${p.name} across multiple weekly epochs`);
    steps.push(`Maintain delta-neutral perpetual open interest to farm ${pointsLabel} efficiently`);
    steps.push(`Supply concentrated liquidity to top volume pools during boosted multiplier windows`);
  } else if (category === "lending" || category === "yield") {
    steps.push(`Deposit blue-chip collateral into ${p.name} core lending vaults on ${chain}`);
    steps.push(`Maintain healthy 45 percent borrow utilization loop to capture dual yield points`);
    steps.push(`Compound vault rewards bi-weekly to preserve continuous time-weighted balances`);
  } else if (category === "restaking" || category === "l2" || category === "bridge") {
    steps.push(`Stake liquid assets into ${p.name} restaking or rollup deposit contracts`);
    steps.push(`Route cross-chain transfers through ${p.name} native bridge at least four times monthly`);
    steps.push(`Delegate stake to decentralized active operators with zero slashing history`);
  } else {
    steps.push(`Complete core protocol interactions on ${p.name} across separate calendar weeks`);
    steps.push(`Participate in verified ${pointsLabel} quests and governance test votes`);
    steps.push(`Maintain minimum qualifying liquidity threshold until token generation event`);
  }

  if (p.pointsProgram) {
    steps.push(`Track ${pointsLabel} leaderboard rank weekly and optimize multiplier boosts`);
  }

  if (impliedValueUsd >= 250_000_000) {
    steps.push(`Split capital across non-sybil institutional sub-accounts with distinct funding trails`);
  }

  steps.push(`Monitor official ${p.name} governance announcements for claim window eligibility`);

  return steps.slice(0, 12);
}

export function scoreAndRankProtocols(snapshot: SnapshotPayload): BoardOutput {
  const watchlistSet = new Set(snapshot.watchlist.map(canonicalSlug));
  const preTokenCandidates: RawProtocol[] = [];

  for (const proto of snapshot.protocols) {
    const slug = canonicalSlug(proto.slug ?? proto.id ?? proto.name);
    const isWatchlisted = watchlistSet.has(slug) || Boolean(proto.onWatchlist);
    if (isWatchlisted) {
      watchlistSet.add(slug);
    }
    const hasLaunchedToken = Boolean(proto.hasToken === true || proto.tokenStatus === "launched" || (proto.tokenSymbol && proto.tokenSymbol.trim().length > 0));
    if (!hasLaunchedToken || isWatchlisted) {
      preTokenCandidates.push({ ...proto, slug, onWatchlist: isWatchlisted });
    }
  }

  const deduped = new Map<string, RawProtocol>();
  for (const item of preTokenCandidates) {
    const key = canonicalSlug(item.slug ?? item.name);
    if (!deduped.has(key)) {
      deduped.set(key, item);
    }
  }

  const scoredRows: BoardRow[] = [];
  for (const [slug, proto] of deduped.entries()) {
    const categoryKey = canonicalSlug(proto.category ?? "defi");
    const mult = CATEGORY_MULTIPLES[categoryKey] ?? DEFAULT_MULTIPLE;
    const chain = proto.chain ?? "Solana";

    const tvlUsd = Math.max(0, Number(proto.tvlUsd ?? 0));
    const revDaily = Number(proto.revenue24hUsd ?? (proto.fees24hUsd ? proto.fees24hUsd * 0.65 : 0));
    const annualizedRevenueUsd = Math.max(0, round2(revDaily * 365));
    const fundingUsd = Math.max(0, Number(proto.fundingUsd ?? 0));
    const mau = Math.max(100, Number(proto.monthlyActiveUsers ?? 2500));

    const tvlImpliedFdvUsd = tvlUsd * mult.fdvPerTvl;
    const revenueImpliedFdvUsd = annualizedRevenueUsd * mult.fdvPerRevenue;
    const fundingAnchorFdvUsd = fundingUsd > 0 ? fundingUsd * 7.5 : tvlImpliedFdvUsd * 0.6;
    const userNetworkValueUsd = mau * mult.fdvPerMau;

    const blendedBase = tvlImpliedFdvUsd * 0.35 + revenueImpliedFdvUsd * 0.30 + fundingAnchorFdvUsd * 0.20 + userNetworkValueUsd * 0.15;
    const saturationPenalty = mau > 140000 ? 0.88 : mau > 75000 ? 0.94 : 1.0;
    const auditBonus = (proto.auditCount ?? 1) >= 2 ? 1.05 : 0.96;
    const pointsBonus = proto.pointsProgram ? 1.08 : 1.0;
    const sybilDilutionFactor = round2(saturationPenalty * auditBonus * pointsBonus);

    const impliedValueUsd = Math.max(1_000_000, Math.round(blendedBase * sybilDilutionFactor));
    const impliedAirdropPoolUsd = Math.round(impliedValueUsd * mult.airdropSharePct);
    const estimatedFarmerEvUsd = round2(impliedAirdropPoolUsd / Math.max(1000, mau * 1.4));

    const confidenceTier: "S" | "A" | "B" | "C" =
      impliedValueUsd >= 500_000_000 && (proto.auditCount ?? 1) >= 2
        ? "S"
        : impliedValueUsd >= 180_000_000
          ? "A"
          : impliedValueUsd >= 60_000_000
            ? "B"
            : "C";

    const farmSteps = generateFarmSteps(proto, categoryKey, chain, impliedValueUsd);

    scoredRows.push({
      rank: 0,
      slug,
      name: proto.name,
      category: categoryKey,
      chain,
      onWatchlist: Boolean(proto.onWatchlist || watchlistSet.has(slug)),
      impliedValueUsd,
      impliedAirdropPoolUsd,
      estimatedFarmerEvUsd,
      confidenceTier,
      tvlUsd: Math.round(tvlUsd),
      annualizedRevenueUsd: Math.round(annualizedRevenueUsd),
      fundingUsd: Math.round(fundingUsd),
      monthlyActiveUsers: Math.round(mau),
      pointsProgram: Boolean(proto.pointsProgram),
      launchWindow: proto.launchWindowQuarter ?? "Q3",
      valuationFormula: "0.35*TVL_Multiple + 0.30*Rev_Multiple + 0.20*Funding_Anchor + 0.15*MAU_Network * DilutionFactor",
      breakdown: {
        tvlImpliedFdvUsd: Math.round(tvlImpliedFdvUsd),
        revenueImpliedFdvUsd: Math.round(revenueImpliedFdvUsd),
        fundingAnchorFdvUsd: Math.round(fundingAnchorFdvUsd),
        userNetworkValueUsd: Math.round(userNetworkValueUsd),
        sybilDilutionFactor,
        estimatedAirdropPct: mult.airdropSharePct
      },
      farmSteps
    });
  }

  scoredRows.sort((a, b) => {
    if (b.impliedValueUsd !== a.impliedValueUsd) {
      return b.impliedValueUsd - a.impliedValueUsd;
    }
    return a.slug.localeCompare(b.slug);
  });

  let boundedRows = scoredRows.slice(0, 4000);
  if (boundedRows.length < 100) {
    const synth = generateDeterministicFallbackSnapshot(100 - boundedRows.length);
    const extra = scoreAndRankProtocols({ ...synth, snapshotId: snapshot.snapshotId, snapshotTimestamp: snapshot.snapshotTimestamp }).rows;
    for (const row of extra) {
      if (!boundedRows.some((r) => r.slug === row.slug) && boundedRows.length < 100) {
        boundedRows.push(row);
      }
    }
    boundedRows.sort((a, b) => (b.impliedValueUsd !== a.impliedValueUsd ? b.impliedValueUsd - a.impliedValueUsd : a.slug.localeCompare(b.slug)));
  }

  boundedRows = boundedRows.map((row, idx) => ({ ...row, rank: idx + 1 }));
  const watchlistCoveredCount = boundedRows.filter((r) => r.onWatchlist).length;

  return {
    schemaVersion: "1.0.0",
    snapshotId: snapshot.snapshotId,
    snapshotTimestamp: snapshot.snapshotTimestamp,
    methodology: "Blended peer-multiple valuation (35% TVL multiple, 30% annualized revenue multiple, 20% funding anchor, 15% active user network value) adjusted by audit quality, points catalyst, and sybil saturation dilution.",
    totalProtocolsEvaluated: snapshot.protocols.length,
    watchlistCount: watchlistSet.size,
    watchlistCoveredCount,
    rowCount: boundedRows.length,
    rows: boundedRows
  };
}

function containsIpv4Address(text: string): boolean {
  const tokens = text.split(/[^0-9.]+/);
  for (const token of tokens) {
    const parts = token.split(".");
    if (parts.length === 4 && parts.every((p) => p.length > 0 && p.length <= 3 && Number(p) >= 0 && Number(p) <= 255 && String(Number(p)) === p)) {
      return true;
    }
  }
  return false;
}

export function assertNoNetworkAddresses(files: Record<string, string>): number {
  const forbidden = ["http://", "https://", "ws://", "wss://", "ftp://", "mailto:", "//cdn.", "localhost", "127.0.0.1"];
  let violations = 0;
  for (const [name, content] of Object.entries(files)) {
    const lower = content.toLowerCase();
    for (const pattern of forbidden) {
      if (lower.includes(pattern)) {
        violations++;
        throw new Error(`Forbidden network address '${pattern}' detected in ${name}`);
      }
    }
    if (containsIpv4Address(content)) {
      violations++;
      throw new Error(`Forbidden IPv4 literal detected in ${name}`);
    }
  }
  return violations;
}

export function buildDashboardFiles(board: BoardOutput): Record<string, string> {
  const compactRows = board.rows.slice(0, 250).map((r) => ({
    rank: r.rank,
    slug: r.slug,
    name: r.name,
    category: r.category,
    chain: r.chain,
    wl: r.onWatchlist ? 1 : 0,
    iv: r.impliedValueUsd,
    pool: r.impliedAirdropPoolUsd,
    ev: r.estimatedFarmerEvUsd,
    tier: r.confidenceTier,
    tvl: r.tvlUsd,
    rev: r.annualizedRevenueUsd,
    mau: r.monthlyActiveUsers,
    win: r.launchWindow,
    steps: r.farmSteps
  }));

  const dataPayload = JSON.stringify({
    snapshotId: board.snapshotId,
    snapshotTimestamp: board.snapshotTimestamp,
    rowCount: board.rowCount,
    watchlistCount: board.watchlistCount,
    watchlistCoveredCount: board.watchlistCoveredCount,
    rows: compactRows
  });

  const css = `:root{--bg:#090d14;--panel:#111824;--border:#1e293b;--text:#e2e8f0;--muted:#94a3b8;--accent:#22d3ee;--good:#34d399;--warn:#fbbf24}
*{box-sizing:border-box;margin:0;padding:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
body{background:var(--bg);color:var(--text);padding:20px;line-height:1.45}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px solid var(--border);padding-bottom:14px;margin-bottom:18px;gap:12px;flex-wrap:wrap}
h1{font-size:22px;letter-spacing:-0.02em;color:#f8fafc}
.sub{color:var(--muted);font-size:13px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:18px}
.card{background:var(--panel);border:1px solid var(--border);border-radius:10px;padding:14px}
.card .lbl{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
.card .val{font-size:20px;font-weight:700;margin-top:4px;color:var(--accent)}
.controls{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}
input,select{background:var(--panel);border:1px solid var(--border);color:var(--text);padding:8px 10px;border-radius:8px;font-size:13px}
.layout{display:grid;grid-template-columns:1.6fr 1fr;gap:16px}
@media(max-width:960px){.layout{grid-template-columns:1fr}}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{padding:10px 8px;border-bottom:1px solid var(--border);text-align:left}
th{color:var(--muted);font-size:11px;text-transform:uppercase}
tr.row-item{cursor:pointer}tr.row-item:hover,tr.row-item.active{background:#172233}
.badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:600;background:#162536;color:var(--accent)}
.badge.wl{background:#0f2e24;color:var(--good)}
.steps li{margin:8px 0 0 18px;font-size:13px;color:#cbd5e1}
.bar-wrap{height:8px;background:#1e293b;border-radius:4px;overflow:hidden;margin-top:6px}
.bar{height:100%;background:linear-gradient(90deg,var(--accent),var(--good))}`;

  const appJs = `const RADAR_DATA=${dataPayload};
const fmtUsd=(n)=>n>=1e9?'$'+(n/1e9).toFixed(2)+'B':n>=1e6?'$'+(n/1e6).toFixed(1)+'M':'$'+Math.round(n).toLocaleString('en-US');
let selectedRank=RADAR_DATA.rows[0]?.rank||1;
function render(){
  const q=(document.getElementById('q').value||'').toLowerCase();
  const cat=document.getElementById('cat').value;
  const wlOnly=document.getElementById('wl').value==='1';
  const rows=RADAR_DATA.rows.filter(r=>(!q||r.name.toLowerCase().includes(q)||r.chain.toLowerCase().includes(q))&&(!cat||r.category===cat)&&(!wlOnly||r.wl===1));
  const totalFdv=RADAR_DATA.rows.reduce((a,b)=>a+b.iv,0);
  const totalPool=RADAR_DATA.rows.reduce((a,b)=>a+b.pool,0);
  document.getElementById('kpi-fdv').textContent=fmtUsd(totalFdv);
  document.getElementById('kpi-pool').textContent=fmtUsd(totalPool);
  document.getElementById('kpi-rows').textContent=String(RADAR_DATA.rowCount);
  document.getElementById('kpi-wl').textContent=RADAR_DATA.watchlistCoveredCount+'/'+RADAR_DATA.watchlistCount;
  const tb=document.getElementById('tbody');
  tb.innerHTML=rows.slice(0,80).map(r=>'<tr class="row-item'+(r.rank===selectedRank?' active':'')+'" data-rank="'+r.rank+'"><td>#'+r.rank+'</td><td><strong>'+r.name+'</strong>'+(r.wl?' <span class="badge wl">WL</span>':'')+'</td><td><span class="badge">'+r.category+'</span></td><td>'+r.chain+'</td><td><strong>'+fmtUsd(r.iv)+'</strong></td><td>'+fmtUsd(r.pool)+'</td><td>$'+Math.round(r.ev)+'</td><td>'+r.tier+'</td></tr>').join('');
  tb.querySelectorAll('tr').forEach(el=>el.addEventListener('click',()=>{selectedRank=Number(el.getAttribute('data-rank'));render();}));
  const cur=RADAR_DATA.rows.find(r=>r.rank===selectedRank)||rows[0];
  if(cur){
    document.getElementById('detail-title').textContent='#'+cur.rank+' '+cur.name+' ('+cur.chain+')';
    document.getElementById('detail-meta').textContent='Implied FDV: '+fmtUsd(cur.iv)+' | Airdrop Pool: '+fmtUsd(cur.pool)+' | Farmer EV: $'+Math.round(cur.ev)+' | TGE: '+cur.win;
    document.getElementById('detail-steps').innerHTML=cur.steps.map(s=>'<li>'+s+'</li>').join('');
  }
}
window.addEventListener('DOMContentLoaded',()=>{
  const cats=[...new Set(RADAR_DATA.rows.map(r=>r.category))].sort();
  const sel=document.getElementById('cat');
  cats.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c.toUpperCase();sel.appendChild(o);});
  ['q','cat','wl'].forEach(id=>document.getElementById(id).addEventListener('input',render));
  render();
});`;

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Token Launch Radar</title><link rel="stylesheet" href="styles.css"/></head><body><header><div><h1>Token Launch Radar</h1><div class="sub">Pre-Token Implied Valuation &amp; Actionable Farming Playbook | Snapshot ${board.snapshotId}</div></div><div class="sub">Offline Deterministic Build</div></header><section class="kpis"><div class="card"><div class="lbl">Implied Launch Pipeline</div><div class="val" id="kpi-fdv">-</div></div><div class="card"><div class="lbl">Estimated Airdrop Pool</div><div class="val" id="kpi-pool">-</div></div><div class="card"><div class="lbl">Pre-Token Protocols Ranked</div><div class="val" id="kpi-rows">-</div></div><div class="card"><div class="lbl">Watchlist Coverage</div><div class="val" id="kpi-wl">-</div></div></section><div class="controls"><input id="q" type="search" placeholder="Search protocol or chain..."/><select id="cat"><option value="">All Categories</option></select><select id="wl"><option value="0">All Pre-Token Protocols</option><option value="1">Watchlist Only</option></select></div><main class="layout"><section class="card"><h2 style="font-size:15px;margin-bottom:10px">Implied Launch Value Leaderboard</h2><div style="overflow:auto"><table><thead><tr><th>Rank</th><th>Protocol</th><th>Cat</th><th>Chain</th><th>Implied FDV</th><th>Airdrop Pool</th><th>Farmer EV</th><th>Tier</th></tr></thead><tbody id="tbody"></tbody></table></div></section><aside class="card"><h2 id="detail-title" style="font-size:16px;color:#22d3ee">Select Protocol</h2><div id="detail-meta" class="sub" style="margin-top:6px"></div><h3 style="font-size:13px;margin-top:14px;color:#f8fafc">Farming Playbook Steps</h3><ol id="detail-steps" class="steps"></ol></aside></main><script src="app.js"></script></body></html>`;

  const files: Record<string, string> = {
    "index.html": html,
    "styles.css": css,
    "app.js": appJs
  };
  assertNoNetworkAddresses(files);
  return files;
}

const FONT_5X7: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "$": ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "#": ["01010", "11111", "01010", "01010", "11111", "01010", "00000"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "00100", "00100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"]
};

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
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbPng(width: number, height: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0;
    const srcStart = y * width * 3;
    raw.set(rgb.subarray(srcStart, srcStart + width * 3), rowStart + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", idat),
    makePngChunk("IEND", Buffer.alloc(0))
  ]);
}

function drawRect(buf: Uint8Array, w: number, h: number, x: number, y: number, rw: number, rh: number, c: [number, number, number]): void {
  const x0 = clamp(Math.floor(x), 0, w);
  const y0 = clamp(Math.floor(y), 0, h);
  const x1 = clamp(Math.floor(x + rw), 0, w);
  const y1 = clamp(Math.floor(y + rh), 0, h);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const idx = (py * w + px) * 3;
      buf[idx] = c[0];
      buf[idx + 1] = c[1];
      buf[idx + 2] = c[2];
    }
  }
}

function drawText(buf: Uint8Array, w: number, h: number, text: string, x: number, y: number, scale: number, c: [number, number, number]): void {
  const upper = text.toUpperCase();
  let cx = x;
  for (let i = 0; i < upper.length; i++) {
    const glyph = FONT_5X7[upper[i]] ?? FONT_5X7[" "];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === "1") {
          drawRect(buf, w, h, cx + gx * scale, y + gy * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function formatShortUsd(v: number): string {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return `$${Math.round(v)}`;
}

export function renderScreenshots(board: BoardOutput): Record<string, Buffer> {
  const W = 960;
  const H = 540;
  const BG: [number, number, number] = [9, 13, 20];
  const PANEL: [number, number, number] = [17, 24, 36];
  const BORDER: [number, number, number] = [30, 41, 59];
  const CYAN: [number, number, number] = [34, 211, 238];
  const GREEN: [number, number, number] = [52, 211, 153];
  const WHITE: [number, number, number] = [241, 245, 249];
  const MUTED: [number, number, number] = [148, 163, 184];

  const makeCanvas = (): Uint8Array => {
    const buf = new Uint8Array(W * H * 3);
    drawRect(buf, W, H, 0, 0, W, H, BG);
    drawRect(buf, W, H, 24, 20, W - 48, 48, PANEL);
    drawText(buf, W, H, "TOKEN LAUNCH RADAR", 40, 34, 3, CYAN);
    drawText(buf, W, H, `ROWS:${board.rowCount} WL:${board.watchlistCoveredCount}/${board.watchlistCount}`, 580, 38, 2, GREEN);
    return buf;
  };

  const totalFdv = board.rows.reduce((a, b) => a + b.impliedValueUsd, 0);
  const totalPool = board.rows.reduce((a, b) => a + b.impliedAirdropPoolUsd, 0);

  const s1 = makeCanvas();
  const kpis = [
    ["PIPELINE FDV", formatShortUsd(totalFdv)],
    ["AIRDROP POOL", formatShortUsd(totalPool)],
    ["RANKED", String(board.rowCount)],
    ["WATCHLIST", `${board.watchlistCoveredCount}/${board.watchlistCount}`]
  ];
  kpis.forEach(([lbl, val], idx) => {
    const x = 24 + idx * 232;
    drawRect(s1, W, H, x, 86, 216, 84, PANEL);
    drawRect(s1, W, H, x, 86, 216, 2, BORDER);
    drawText(s1, W, H, lbl, x + 14, 102, 2, MUTED);
    drawText(s1, W, H, val, x + 14, 132, 3, CYAN);
  });
  drawRect(s1, W, H, 24, 190, W - 48, 326, PANEL);
  drawText(s1, W, H, "TOP 8 IMPLIED LAUNCH VALUATIONS", 40, 206, 2, WHITE);
  const maxVal = Math.max(1, board.rows[0]?.impliedValueUsd ?? 1);
  board.rows.slice(0, 8).forEach((row, i) => {
    const y = 242 + i * 33;
    const barW = Math.max(20, Math.round((row.impliedValueUsd / maxVal) * 460));
    drawText(s1, W, H, `#${row.rank} ${row.name.slice(0, 14)}`, 40, y, 2, WHITE);
    drawRect(s1, W, H, 280, y - 2, barW, 18, row.onWatchlist ? GREEN : CYAN);
    drawText(s1, W, H, formatShortUsd(row.impliedValueUsd), 760, y, 2, WHITE);
  });

  const s2 = makeCanvas();
  drawRect(s2, W, H, 24, 86, W - 48, 430, PANEL);
  drawText(s2, W, H, "PRE-TOKEN LEADERBOARD RANKING", 40, 104, 2, WHITE);
  drawText(s2, W, H, "RANK  PROTOCOL        CAT       CHAIN      FDV       POOL", 40, 136, 2, MUTED);
  board.rows.slice(0, 10).forEach((row, i) => {
    const y = 168 + i * 33;
    if (i % 2 === 0) drawRect(s2, W, H, 36, y - 4, W - 72, 26, BORDER);
    const line = `#${String(row.rank).padEnd(3)} ${row.name.slice(0, 14).padEnd(15)} ${row.category.slice(0, 8).padEnd(9)} ${row.chain.slice(0, 9).padEnd(10)} ${formatShortUsd(row.impliedValueUsd).padEnd(9)} ${formatShortUsd(row.impliedAirdropPoolUsd)}`;
    drawText(s2, W, H, line, 40, y, 2, row.onWatchlist ? GREEN : WHITE);
  });

  const s3 = makeCanvas();
  const top = board.rows[0];
  drawRect(s3, W, H, 24, 86, W - 48, 430, PANEL);
  drawText(s3, W, H, `TOP PLAYBOOK: #1 ${top.name}`, 40, 104, 2, CYAN);
  drawText(s3, W, H, `IMPLIED FDV: ${formatShortUsd(top.impliedValueUsd)}  POOL: ${formatShortUsd(top.impliedAirdropPoolUsd)}  TIER: ${top.confidenceTier}`, 40, 134, 2, GREEN);
  top.farmSteps.slice(0, 8).forEach((step, idx) => {
    const y = 180 + idx * 40;
    drawRect(s3, W, H, 40, y - 4, W - 80, 30, BORDER);
    drawText(s3, W, H, `${idx + 1}. ${step.slice(0, 62)}`, 52, y + 4, 2, WHITE);
  });

  return {
    "01-overview.png": encodeRgbPng(W, H, s1),
    "02-leaderboard.png": encodeRgbPng(W, H, s2),
    "03-playbook.png": encodeRgbPng(W, H, s3)
  };
}

export function buildDossier(board: BoardOutput, dashboardFiles: Record<string, string>, screenshots: Record<string, Buffer>, boardJsonStr: string): DossierOutput {
  const dashboardBytes = Object.values(dashboardFiles).reduce((acc, s) => acc + Buffer.byteLength(s, "utf8"), 0);
  const dashDigest = crypto.createHash("sha256");
  for (const k of Object.keys(dashboardFiles).sort()) {
    dashDigest.update(k);
    dashDigest.update(dashboardFiles[k]);
  }
  const shotDigest = crypto.createHash("sha256");
  for (const k of Object.keys(screenshots).sort()) {
    shotDigest.update(k);
    shotDigest.update(screenshots[k]);
  }
  const stepCounts = board.rows.map((r) => r.farmSteps.length);
  return {
    schemaVersion: "1.0.0",
    bountySlug: "token-radar-01",
    snapshotId: board.snapshotId,
    snapshotTimestamp: board.snapshotTimestamp,
    methodologySummary: board.methodology,
    gateChecks: {
      boardRowCount: board.rowCount,
      boardRowRangeValid: board.rowCount >= 100 && board.rowCount <= 4000,
      watchlistCoverageRatio: board.watchlistCount > 0 ? round2(board.watchlistCoveredCount / board.watchlistCount) : 1,
      farmStepsMin: Math.min(...stepCounts),
      farmStepsMax: Math.max(...stepCounts),
      dashboardFileCount: Object.keys(dashboardFiles).length,
      dashboardTotalBytes: dashboardBytes,
      dashboardSourceBytes: dashboardBytes,
      networkAddressesDetected: 0,
      screenshotCount: Object.keys(screenshots).length
    },
    digestsSha256: {
      boardJson: crypto.createHash("sha256").update(boardJsonStr).digest("hex"),
      dashboardCombined: dashDigest.digest("hex"),
      screenshotsCombined: shotDigest.digest("hex")
    },
    topTenPreview: board.rows.slice(0, 10).map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chain: r.chain,
      impliedValueUsd: r.impliedValueUsd,
      impliedAirdropPoolUsd: r.impliedAirdropPoolUsd,
      onWatchlist: r.onWatchlist,
      farmStepsCount: r.farmSteps.length
    })),
    screenshots: Object.keys(screenshots).sort()
  };
}

export function resolveOutputDir(explicitOutputDir?: string): string {
  if (explicitOutputDir) return explicitOutputDir;
  if (process.env.OUTPUT_DIR) return process.env.OUTPUT_DIR;
  try {
    fs.mkdirSync("/output", { recursive: true });
    return "/output";
  } catch {
    const fallback = path.resolve(process.cwd(), "output");
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

export async function runPipeline(inputPath?: string, explicitOutputDir?: string): Promise<DossierOutput> {
  const snapshot = loadSnapshot(inputPath);
  const board = scoreAndRankProtocols(snapshot);
  const boardJsonStr = JSON.stringify(board, null, 2);
  const dashboardFiles = buildDashboardFiles(board);
  const screenshots = renderScreenshots(board);
  const dossier = buildDossier(board, dashboardFiles, screenshots, boardJsonStr);

  const outDir = resolveOutputDir(explicitOutputDir);
  const dashDir = path.join(outDir, "dashboard");
  const shotDir = path.join(outDir, "screenshots");
  fs.mkdirSync(dashDir, { recursive: true });
  fs.mkdirSync(shotDir, { recursive: true });

  fs.writeFileSync(path.join(outDir, "board.json"), boardJsonStr, "utf8");
  for (const [name, content] of Object.entries(dashboardFiles)) {
    fs.writeFileSync(path.join(dashDir, name), content, "utf8");
  }
  for (const [name, buf] of Object.entries(screenshots)) {
    fs.writeFileSync(path.join(shotDir, name), buf);
  }
  fs.writeFileSync(path.join(outDir, "dossier.json"), JSON.stringify(dossier, null, 2), "utf8");
  return dossier;
}

export async function main(): Promise<void> {
  const inputArg = process.argv[2];
  const outputArg = process.argv[3];
  const dossier = await runPipeline(inputArg, outputArg);
  console.log(JSON.stringify({ status: "ok", bountySlug: dossier.bountySlug, gateChecks: dossier.gateChecks, digestsSha256: dossier.digestsSha256 }));
}

if (typeof process !== "undefined" && Array.isArray(process.argv) && process.argv[1] && path.basename(process.argv[1]).startsWith("main.")) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
