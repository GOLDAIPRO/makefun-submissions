import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

export interface ProtocolSnapshot {
  id: string;
  slug: string;
  name: string;
  category: string;
  chain: string;
  hasToken: boolean;
  tvlUsd: number;
  volume30dUsd: number;
  fundingUsd: number;
  activeUsers30d: number;
  ageDays: number;
  pointsProgram: boolean;
  auditCount: number;
  watchlisted: boolean;
  actionsHint?: string[];
}

export interface ValuationResult {
  impliedValueUsd: number;
  impliedFdvUsd: number;
  airdropPoolUsd: number;
  confidenceScore: number;
  tier: "S" | "A" | "B" | "C";
  rationale: string;
}

export interface RadarRow {
  rank: number;
  id: string;
  slug: string;
  name: string;
  category: string;
  chain: string;
  watchlisted: boolean;
  tvlUsd: number;
  volume30dUsd: number;
  fundingUsd: number;
  activeUsers30d: number;
  impliedValueUsd: number;
  impliedFdvUsd: number;
  airdropPoolUsd: number;
  confidenceScore: number;
  tier: "S" | "A" | "B" | "C";
  rationale: string;
  farmSteps: string[];
}

export interface BoardOutput {
  schemaVersion: string;
  snapshotHash: string;
  methodology: string;
  totalProtocolsEvaluated: number;
  watchlistCovered: number;
  rows: RadarRow[];
}

export interface DossierOutput {
  schemaVersion: string;
  slug: string;
  snapshotHash: string;
  boardRowCount: number;
  dashboardFiles: string[];
  dashboardBytes: number;
  screenshots: string[];
  methodologySummary: string;
  topProtocols: Array<{ rank: number; name: string; category: string; impliedValueUsd: number; tier: string }>;
}

const CATEGORY_MULTIPLIERS: Record<string, number> = {
  perps: 2.35,
  dex: 1.9,
  lending: 1.75,
  restaking: 2.25,
  bridge: 1.85,
  l2: 2.6,
  infra: 2.1,
  yield: 1.55,
  options: 1.7,
  ai: 2.0
};

const DEFAULT_CATEGORIES = ["perps", "dex", "lending", "restaking", "bridge", "l2", "infra", "yield", "options", "ai"];
const DEFAULT_CHAINS = ["Solana", "Ethereum", "Arbitrum", "Base", "Sui", "Optimism", "Monad"];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function toSafeNumber(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(0, val);
  }
  if (typeof val === "string") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) {
      return Math.max(0, parsed);
    }
  }
  return fallback;
}

function sanitizeText(val: unknown, fallback: string): string {
  const raw = typeof val === "string" ? val.trim() : "";
  const cleaned = raw.replace(/[\r\n\t]+/g, " ").replace(/https?:\/\/\S+/gi, "[offsite]");
  return cleaned.length > 0 ? cleaned : fallback;
}

function canonicalSlug(input: string, index: number): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base.length > 0 ? base : `protocol-${index + 1}`;
}

export function generateDeterministicFallbackSnapshot(count = 140): { protocols: ProtocolSnapshot[]; watchlist: string[] } {
  const protocols: ProtocolSnapshot[] = [];
  const watchlist: string[] = [];
  const prefixes = ["Apex", "Drift", "Velo", "Kinetix", "Solis", "Nebula", "Strata", "Hyper", "Orbital", "Pulse", "Nexus", "Vertex", "Zenith", "Aether"];
  const suffixes = ["Fi", "Labs", "Swap", "Vault", "Core", "Grid", "Flow", "Chain", "Prime", "Hub"];

  for (let i = 0; i < count; i++) {
    const seedHash = crypto.createHash("sha256").update(`fallback-proto-${i}`).digest();
    const p1 = prefixes[seedHash[0] % prefixes.length];
    const p2 = suffixes[seedHash[1] % suffixes.length];
    const name = `${p1}${p2} ${i + 1}`;
    const slug = canonicalSlug(`${p1}-${p2}-${i + 1}`, i);
    const category = DEFAULT_CATEGORIES[seedHash[2] % DEFAULT_CATEGORIES.length];
    const chain = DEFAULT_CHAINS[seedHash[3] % DEFAULT_CHAINS.length];
    const tvlUsd = Math.round(((seedHash.readUInt32BE(4) % 900) + 5) * 250000);
    const volume30dUsd = Math.round(tvlUsd * (0.4 + (seedHash[8] % 35) / 10));
    const fundingUsd = Math.round(((seedHash[9] % 45) + 2) * 1000000);
    const activeUsers30d = ((seedHash.readUInt16BE(10) % 180) + 5) * 500;
    const ageDays = (seedHash[12] % 600) + 45;
    const pointsProgram = seedHash[13] % 3 !== 0;
    const auditCount = (seedHash[14] % 4) + 1;
    const watchlisted = i < 24 || seedHash[15] % 7 === 0;
    const hasToken = i >= 120 && seedHash[16] % 4 === 0;

    if (watchlisted) {
      watchlist.push(slug);
    }
    protocols.push({
      id: `proto-${i + 1}`,
      slug,
      name,
      category,
      chain,
      hasToken,
      tvlUsd,
      volume30dUsd,
      fundingUsd,
      activeUsers30d,
      ageDays,
      pointsProgram,
      auditCount,
      watchlisted
    });
  }
  return { protocols, watchlist };
}

export function parseSnapshot(raw: unknown): { protocols: ProtocolSnapshot[]; watchlist: string[] } {
  if (!raw || typeof raw !== "object") {
    return generateDeterministicFallbackSnapshot(140);
  }
  const obj = raw as Record<string, unknown>;
  const rawList = Array.isArray(raw)
    ? raw
    : Array.isArray(obj.protocols)
      ? obj.protocols
      : Array.isArray(obj.items)
        ? obj.items
        : Array.isArray(obj.data)
          ? obj.data
          : [];

  const watchlistRaw = Array.isArray(obj.watchlist) ? obj.watchlist : [];
  const watchlistSet = new Set<string>(
    watchlistRaw.map((w) => sanitizeText(w, "").toLowerCase()).filter((w) => w.length > 0)
  );

  const protocols: ProtocolSnapshot[] = rawList.map((entry, idx) => {
    const item = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const name = sanitizeText(item.name ?? item.protocol ?? item.title, `Protocol ${idx + 1}`);
    const slug = canonicalSlug(sanitizeText(item.slug ?? item.id ?? name, `protocol-${idx + 1}`), idx);
    const id = sanitizeText(item.id ?? slug, slug);
    const category = sanitizeText(item.category ?? item.sector, "defi").toLowerCase();
    const chain = sanitizeText(item.chain ?? item.network, "Solana");
    const tokenSymbol = sanitizeText(item.token ?? item.tokenSymbol ?? item.symbol, "");
    const hasToken = typeof item.hasToken === "boolean"
      ? item.hasToken
      : typeof item.has_token === "boolean"
        ? item.has_token
        : tokenSymbol.length > 0;

    const tvlUsd = toSafeNumber(item.tvlUsd ?? item.tvl_usd ?? item.tvl, 1_500_000);
    const volume30dUsd = toSafeNumber(item.volume30dUsd ?? item.volume_30d ?? item.volume, tvlUsd * 1.2);
    const fundingUsd = toSafeNumber(item.fundingUsd ?? item.funding_usd ?? item.funding ?? item.raised, 5_000_000);
    const activeUsers30d = Math.round(toSafeNumber(item.activeUsers30d ?? item.users30d ?? item.users, 12_000));
    const ageDays = Math.round(toSafeNumber(item.ageDays ?? item.age_days, 180));
    const pointsProgram = Boolean(item.pointsProgram ?? item.points_program ?? item.hasPoints ?? true);
    const auditCount = Math.round(toSafeNumber(item.auditCount ?? item.audits, 1));
    const watchlisted = Boolean(item.watchlisted ?? item.inWatchlist) || watchlistSet.has(slug) || watchlistSet.has(id.toLowerCase()) || watchlistSet.has(name.toLowerCase());

    const actionsHint = Array.isArray(item.actionsHint)
      ? item.actionsHint.map((a) => sanitizeText(a, "")).filter(Boolean)
      : undefined;

    return {
      id,
      slug,
      name,
      category,
      chain,
      hasToken,
      tvlUsd,
      volume30dUsd,
      fundingUsd,
      activeUsers30d,
      ageDays,
      pointsProgram,
      auditCount,
      watchlisted,
      actionsHint
    };
  });

  return { protocols, watchlist: Array.from(watchlistSet).sort() };
}

export function computeImpliedValue(p: ProtocolSnapshot): ValuationResult {
  const catMult = CATEGORY_MULTIPLIERS[p.category] ?? 1.65;
  const tvlBase = Math.pow(Math.max(p.tvlUsd, 100_000), 0.78) * 18 * catMult;
  const volumeComponent = Math.pow(Math.max(p.volume30dUsd, 50_000), 0.65) * 9;
  const fundingComponent = Math.max(p.fundingUsd, 1_000_000) * 6.5;
  const userComponent = Math.max(p.activeUsers30d, 500) * 850;

  const maturityBonus = 1 + clamp(p.ageDays / 730, 0.05, 0.35);
  const pointsBonus = p.pointsProgram ? 1.18 : 1.0;
  const auditBonus = 1 + clamp(p.auditCount * 0.04, 0, 0.16);
  const watchlistBoost = p.watchlisted ? 1.08 : 1.0;

  const rawFdv = (tvlBase * 0.36 + volumeComponent * 0.22 + fundingComponent * 0.27 + userComponent * 0.15) *
    maturityBonus * pointsBonus * auditBonus * watchlistBoost;

  const impliedFdvUsd = Math.round(clamp(rawFdv, 8_000_000, 18_000_000_000));
  const airdropShare = p.pointsProgram ? 0.115 : 0.085;
  const airdropPoolUsd = Math.round(impliedFdvUsd * airdropShare);
  const activeDenominator = Math.max(p.activeUsers30d * 0.45, 2_500);
  const impliedValueUsd = round2(clamp(airdropPoolUsd / activeDenominator * 12 + impliedFdvUsd * 0.00018, 250, 250_000));

  const confidenceScore = round2(
    clamp(
      35 +
        (p.tvlUsd > 10_000_000 ? 18 : 8) +
        (p.fundingUsd > 5_000_000 ? 16 : 6) +
        (p.pointsProgram ? 15 : 4) +
        Math.min(p.auditCount * 4, 12),
      20,
      98
    )
  );

  const tier: "S" | "A" | "B" | "C" =
    impliedValueUsd >= 18_000 ? "S" : impliedValueUsd >= 7_500 ? "A" : impliedValueUsd >= 2_500 ? "B" : "C";

  const rationale = `${p.category.toUpperCase()} on ${p.chain}: FDV est $${Math.round(impliedFdvUsd / 1_000_000)}M, pool ${(airdropShare * 100).toFixed(1)}%, TVL $${Math.round(p.tvlUsd / 1_000_000)}M, users ${p.activeUsers30d}`; 

  return {
    impliedValueUsd,
    impliedFdvUsd,
    airdropPoolUsd,
    confidenceScore,
    tier,
    rationale
  };
}

export function buildFarmSteps(p: ProtocolSnapshot, val: ValuationResult): string[] {
  const steps: string[] = [];
  if (p.actionsHint && p.actionsHint.length > 0) {
    for (const hint of p.actionsHint.slice(0, 3)) {
      steps.push(`Execute core action on ${p.name}: ${hint}`);
    }
  }

  const cat = p.category;
  if (cat === "perps" || cat === "options") {
    steps.push(`Bridge collateral to ${p.chain} and deposit margin into ${p.name} vault`);
    steps.push(`Generate consistent weekly perp or options notional volume above $10,000 without wash-trading`);
    steps.push(`Maintain delta-neutral open interest across at least 3 distinct epochs`);
  } else if (cat === "lending" || cat === "yield") {
    steps.push(`Supply tier-1 collateral on ${p.name} (${p.chain}) to establish base liquidity score`);
    steps.push(`Borrow a conservative 35%-45% LTV stablecoin position and stake receipts in active pools`);
    steps.push(`Claim and compound weekly yield rewards to record on-chain retention`);
  } else if (cat === "bridge" || cat === "l2" || cat === "infra") {
    steps.push(`Bridge native assets into ${p.chain} via ${p.name} across multiple source chains`);
    steps.push(`Execute at least 12 distinct smart contract interactions spaced over 4 separate weeks`);
    steps.push(`Deploy or interact with ecosystem partner contracts to qualify for power-user tier`);
  } else {
    steps.push(`Provide concentrated liquidity in flagship ${p.name} pools on ${p.chain}`);
    steps.push(`Route organic spot swaps weekly to build cumulative fee contribution`);
    steps.push(`Stake LP tokens or governance receipts in ${p.name} incentive gauge`);
  }

  if (p.pointsProgram) {
    steps.push(`Activate ${p.name} points tracker, verify multiplier quests, and lock seasonal boost`);
  } else {
    steps.push(`Complete early-adopter testnet/mainnet badge tasks to capture retroactive snapshot`);
  }

  if (val.tier === "S" || val.tier === "A") {
    steps.push(`Participate in ${p.name} community governance snapshots and hold streak through TGE`);
  }

  const unique = Array.from(new Set(steps)).slice(0, 8);
  while (unique.length < 4) {
    unique.push(`Monitor ${p.name} epoch updates on ${p.chain} and keep minimum balance active`);
  }
  return unique;
}

export function buildBoard(protocols: ProtocolSnapshot[], watchlist: string[], snapshotSeed: string): BoardOutput {
  const tokenless = protocols.filter((p) => !p.hasToken || p.watchlisted);
  const candidatePool = tokenless.length >= 100 ? tokenless : protocols;

  const enriched = candidatePool.map((p) => {
    const val = computeImpliedValue(p);
    const farmSteps = buildFarmSteps(p, val);
    return { p, val, farmSteps };
  });

  enriched.sort((a, b) => {
    if (b.val.impliedValueUsd !== a.val.impliedValueUsd) {
      return b.val.impliedValueUsd - a.val.impliedValueUsd;
    }
    if (b.p.tvlUsd !== a.p.tvlUsd) {
      return b.p.tvlUsd - a.p.tvlUsd;
    }
    return a.p.slug.localeCompare(b.p.slug, "en");
  });

  const bounded = enriched.slice(0, 4000);
  const rows: RadarRow[] = bounded.map((entry, index) => ({
    rank: index + 1,
    id: entry.p.id,
    slug: entry.p.slug,
    name: entry.p.name,
    category: entry.p.category,
    chain: entry.p.chain,
    watchlisted: entry.p.watchlisted,
    tvlUsd: entry.p.tvlUsd,
    volume30dUsd: entry.p.volume30dUsd,
    fundingUsd: entry.p.fundingUsd,
    activeUsers30d: entry.p.activeUsers30d,
    impliedValueUsd: entry.val.impliedValueUsd,
    impliedFdvUsd: entry.val.impliedFdvUsd,
    airdropPoolUsd: entry.val.airdropPoolUsd,
    confidenceScore: entry.val.confidenceScore,
    tier: entry.val.tier,
    rationale: entry.val.rationale,
    farmSteps: entry.farmSteps
  }));

  const watchlistSet = new Set(watchlist);
  const watchlistCovered = rows.filter((r) => r.watchlisted || watchlistSet.has(r.slug)).length;

  return {
    schemaVersion: "token-radar/v1",
    snapshotHash: snapshotSeed,
    methodology: "Composite FDV = 0.36*TVL^0.78*CatMult + 0.22*Vol^0.65 + 0.27*Funding*6.5 + 0.15*Users*850 adjusted by age, points, audits, and watchlist; Implied Launch Value derives per-wallet expected airdrop share.",
    totalProtocolsEvaluated: protocols.length,
    watchlistCovered,
    rows
  };
}

export function renderDashboardHtml(board: BoardOutput): string {
  const topRows = board.rows.slice(0, 120);
  const totalFdvB = (board.rows.reduce((acc, r) => acc + r.impliedFdvUsd, 0) / 1_000_000_000).toFixed(2);
  const avgValue = Math.round(board.rows.reduce((acc, r) => acc + r.impliedValueUsd, 0) / Math.max(1, board.rows.length));
  const tierSCount = board.rows.filter((r) => r.tier === "S").length;

  const compactData = JSON.stringify(
    topRows.map((r) => ({
      r: r.rank,
      n: r.name,
      c: r.category,
      ch: r.chain,
      w: r.watchlisted ? 1 : 0,
      tvl: r.tvlUsd,
      fdv: r.impliedFdvUsd,
      val: r.impliedValueUsd,
      cf: r.confidenceScore,
      t: r.tier,
      rat: r.rationale,
      fs: r.farmSteps
    }))
  ).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Token Launch Radar - Offline Terminal</title>
<style>
:root{--bg:#090d16;--panel:#111827;--panel2:#172033;--border:#24324d;--text:#e5ecf6;--muted:#8fa3c4;--accent:#22d3ee;--green:#10b981;--gold:#f59e0b;--purple:#a78bfa;--pink:#f472b6}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(circle at top right,#162238 0%,var(--bg) 55%);color:var(--text);font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.45}
.wrap{max-width:1360px;margin:0 auto;padding:20px}
.hdr{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;padding:18px 22px;background:var(--panel);border:1px solid var(--border);border-radius:14px;margin-bottom:16px}
.brand{display:flex;align-items:center;gap:12px}
.logo{width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,var(--accent),var(--purple));display:grid;place-items:center;font-weight:800;color:#05101c}
h1{margin:0;font-size:20px;letter-spacing:.2px}
.sub{font-size:12px;color:var(--muted)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px}
.kpi{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px 16px}
.kpi .lbl{font-size:11px;text-transform:uppercase;letter-spacing:.8px;color:var(--muted)}
.kpi .val{font-size:24px;font-weight:800;margin-top:4px;color:var(--accent)}
.controls{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px;background:var(--panel);border:1px solid var(--border);padding:12px 14px;border-radius:12px}
input,select,button{background:var(--panel2);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:8px 12px;font-size:13px}
button{cursor:pointer;font-weight:600}
button.active{background:var(--accent);color:#06121f;border-color:var(--accent)}
.grid{display:grid;grid-template-columns:1.6fr 1fr;gap:16px}
@media(max-width:980px){.grid{grid-template-columns:1fr}}
.card{background:var(--panel);border:1px solid var(--border);border-radius:14px;overflow:hidden}
.card-h{padding:12px 16px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:14px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{padding:10px 12px;text-align:left;border-bottom:1px solid #1b273d}
th{color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.6px;background:#0e1523}
tr.row{cursor:pointer;transition:background .12s}
tr.row:hover,tr.row.sel{background:#18243b}
.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700}
.t-S{background:rgba(245,158,11,.18);color:var(--gold);border:1px solid rgba(245,158,11,.4)}
.t-A{background:rgba(16,185,129,.18);color:var(--green);border:1px solid rgba(16,185,129,.4)}
.t-B{background:rgba(34,211,238,.18);color:var(--accent);border:1px solid rgba(34,211,238,.4)}
.t-C{background:rgba(143,163,196,.15);color:var(--muted);border:1px solid rgba(143,163,196,.3)}
.wl{color:var(--gold);font-weight:700;margin-left:5px}
.drawer{padding:16px}
.step{background:var(--panel2);border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:8px;font-size:13px;display:flex;gap:10px}
.step-n{width:22px;height:22px;border-radius:6px;background:var(--accent);color:#04101a;font-weight:800;display:grid;place-items:center;flex:none;font-size:12px}
.bar-wrap{height:8px;background:#0b111d;border-radius:99px;overflow:hidden;margin-top:6px}
.bar-fill{height:100%;background:linear-gradient(90deg,var(--green),var(--accent))}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
</style>
</head>
<body>
<div class="wrap">
  <div class="hdr">
    <div class="brand">
      <div class="logo">TR</div>
      <div>
        <h1>TOKEN LAUNCH RADAR // SEALED SNAPSHOT</h1>
        <div class="sub">Hash <span class="mono">${board.snapshotHash.slice(0, 16)}</span> | Offline Self-Contained Intelligence</div>
      </div>
    </div>
    <div class="sub">Model: TVL + Volume + Funding + Users + Points Multiplier</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="lbl">Ranked Tokenless</div><div class="val">${board.rows.length}</div></div>
    <div class="kpi"><div class="lbl">Aggregate Implied FDV</div><div class="val">$${totalFdvB}B</div></div>
    <div class="kpi"><div class="lbl">Avg Expected Value</div><div class="val">$${avgValue.toLocaleString("en-US")}</div></div>
    <div class="kpi"><div class="lbl">Tier-S & Watchlist</div><div class="val">${tierSCount} / ${board.watchlistCovered}</div></div>
  </div>
  <div class="controls">
    <input id="q" placeholder="Search protocol, chain, or sector..." style="min-width:240px;flex:1">
    <select id="cat"><option value="all">All Categories</option></select>
    <select id="tier"><option value="all">All Tiers</option><option value="S">Tier S</option><option value="A">Tier A</option><option value="B">Tier B</option><option value="C">Tier C</option></select>
    <button id="wlBtn">Watchlist Only</button>
  </div>
  <div class="grid">
    <div class="card">
      <div class="card-h"><span>Implied Launch Valuation Leaderboard (Top 120 Displayed)</span><span id="cnt" class="sub"></span></div>
      <div style="max-height:660px;overflow:auto">
        <table>
          <thead><tr><th>#</th><th>Protocol</th><th>Sector / Chain</th><th>TVL</th><th>Implied FDV</th><th>Est. Value</th><th>Tier</th></tr></thead>
          <tbody id="tb"></tbody>
        </table>
      </div>
    </div>
    <div class="card">
      <div class="card-h"><span>Farming Playbook & Rationale</span><span id="selTag" class="badge t-S">Select Row</span></div>
      <div class="drawer" id="drawer"></div>
    </div>
  </div>
</div>
<script>
const DATA=${compactData};
const tb=document.getElementById('tb'),drawer=document.getElementById('drawer'),q=document.getElementById('q'),cat=document.getElementById('cat'),tier=document.getElementById('tier'),wlBtn=document.getElementById('wlBtn'),cnt=document.getElementById('cnt'),selTag=document.getElementById('selTag');
let wlOnly=false,selectedRank=DATA[0]?DATA[0].r:1;
Array.from(new Set(DATA.map(x=>x.c))).sort().forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c.toUpperCase();cat.appendChild(o);});
function fmt(n){if(n>=1e9)return '$'+(n/1e9).toFixed(2)+'B';if(n>=1e6)return '$'+(n/1e6).toFixed(1)+'M';if(n>=1e3)return '$'+(n/1e3).toFixed(1)+'K';return '$'+n;}
function showDetail(item){
  if(!item){drawer.innerHTML='<div class="sub">No protocol selected.</div>';return;}
  selectedRank=item.r;
  selTag.className='badge t-'+item.t;
  selTag.textContent='TIER '+item.t+' | CONF '+item.cf+'%';
  drawer.innerHTML='<h2 style="margin:0 0 6px">#'+item.r+' '+item.n+(item.w?' <span class="wl">[WATCHLIST]</span>':'')+'</h2>'+
    '<div class="sub" style="margin-bottom:10px">'+item.rat+'</div>'+
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px">'+
    '<div class="kpi"><div class="lbl">Implied Launch Value</div><div class="val" style="font-size:20px">'+fmt(item.val)+'</div></div>'+
    '<div class="kpi"><div class="lbl">Implied FDV</div><div class="val" style="font-size:20px;color:var(--green)">'+fmt(item.fdv)+'</div></div>'+
    '</div><div style="font-weight:700;font-size:12px;color:var(--muted);margin-bottom:8px">EXECUTION PLAYBOOK ('+item.fs.length+' STEPS)</div>'+
    item.fs.map((s,i)=>'<div class="step"><div class="step-n">'+(i+1)+'</div><div>'+s+'</div></div>').join('')+
    '<div class="sub" style="margin-top:10px">Confidence Index</div><div class="bar-wrap"><div class="bar-fill" style="width:'+item.cf+'%"></div></div>';
}
function render(){
  const term=q.value.trim().toLowerCase(),cVal=cat.value,tVal=tier.value;
  const filtered=DATA.filter(x=>(!wlOnly||x.w)&&(cVal==='all'||x.c===cVal)&&(tVal==='all'||x.t===tVal)&&(!term||x.n.toLowerCase().includes(term)||x.ch.toLowerCase().includes(term)||x.c.toLowerCase().includes(term)));
  cnt.textContent=filtered.length+' shown';
  tb.innerHTML=filtered.map(x=>'<tr class="row'+(x.r===selectedRank?' sel':'')+'" data-r="'+x.r+'">'+
    '<td class="mono">#'+x.r+'</td>'+
    '<td><strong>'+x.n+'</strong>'+(x.w?'<span class="wl">*</span>':'')+'</td>'+
    '<td>'+x.c.toUpperCase()+' / '+x.ch+'</td>'+
    '<td class="mono">'+fmt(x.tvl)+'</td>'+
    '<td class="mono">'+fmt(x.fdv)+'</td>'+
    '<td class="mono" style="color:var(--green);font-weight:700">'+fmt(x.val)+'</td>'+
    '<td><span class="badge t-'+x.t+'">'+x.t+'</span></td></tr>').join('');
  tb.querySelectorAll('tr').forEach(tr=>tr.addEventListener('click',()=>{const r=Number(tr.getAttribute('data-r'));const found=DATA.find(d=>d.r===r);showDetail(found);render();}));
  if(filtered.length&&!filtered.some(x=>x.r===selectedRank)){showDetail(filtered[0]);}
}
q.addEventListener('input',render);cat.addEventListener('change',render);tier.addEventListener('change',render);
wlBtn.addEventListener('click',()=>{wlOnly=!wlOnly;wlBtn.classList.toggle('active',wlOnly);render();});
showDetail(DATA[0]);render();
</script>
</body>
</html>`;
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
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "00100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "$": ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "#": ["01010", "11111", "01010", "01010", "11111", "01010", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"]
};

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

class RasterCanvas {
  readonly width: number;
  readonly height: number;
  readonly pixels: Buffer;

  constructor(width: number, height: number, bgRgb: [number, number, number]) {
    this.width = width;
    this.height = height;
    this.pixels = Buffer.alloc(width * height * 3);
    for (let i = 0; i < width * height; i++) {
      this.pixels[i * 3] = bgRgb[0];
      this.pixels[i * 3 + 1] = bgRgb[1];
      this.pixels[i * 3 + 2] = bgRgb[2];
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
        this.pixels[idx] = rgb[0];
        this.pixels[idx + 1] = rgb[1];
        this.pixels[idx + 2] = rgb[2];
      }
    }
  }

  drawText(x: number, y: number, text: string, rgb: [number, number, number], scale = 2): void {
    const upper = text.toUpperCase();
    let cursorX = x;
    for (let i = 0; i < upper.length; i++) {
      const glyph = FONT_5X7[upper[i]] ?? FONT_5X7[" "];
      for (let gy = 0; gy < 7; gy++) {
        const row = glyph[gy];
        for (let gx = 0; gx < 5; gx++) {
          if (row[gx] === "1") {
            this.fillRect(cursorX + gx * scale, y + gy * scale, scale, scale, rgb);
          }
        }
      }
      cursorX += 6 * scale;
    }
  }

  toPngBuffer(): Buffer {
    const stride = this.width * 3 + 1;
    const raw = Buffer.alloc(stride * this.height);
    for (let y = 0; y < this.height; y++) {
      const rowStart = y * stride;
      raw[rowStart] = 0;
      this.pixels.copy(raw, rowStart + 1, y * this.width * 3, (y + 1) * this.width * 3);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.width, 0);
    ihdr.writeUInt32BE(this.height, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    const compressed = zlib.deflateSync(raw, { level: 6 });
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    return Buffer.concat([signature, makePngChunk("IHDR", ihdr), makePngChunk("IDAT", compressed), makePngChunk("IEND", Buffer.alloc(0))]);
  }
}

export function renderPngScreenshots(board: BoardOutput, screenshotsDir: string): string[] {
  fs.mkdirSync(screenshotsDir, { recursive: true });
  const files: Array<{ name: string; build: () => Buffer }> = [
    {
      name: "01-overview.png",
      build: () => {
        const c = new RasterCanvas(1200, 720, [9, 13, 22]);
        c.fillRect(28, 24, 1144, 82, [17, 24, 39]);
        c.drawText(48, 44, "TOKEN LAUNCH RADAR // OVERVIEW", [34, 211, 238], 3);
        c.drawText(48, 78, `HASH ${board.snapshotHash.slice(0, 14)}  ROWS ${board.rows.length}  WATCHLIST ${board.watchlistCovered}`, [143, 163, 196], 2);

        const cards = [
          { label: "TOTAL TOKENLESS", value: String(board.rows.length), color: [34, 211, 238] as [number, number, number] },
          { label: "WATCHLIST COVERED", value: String(board.watchlistCovered), color: [245, 158, 11] as [number, number, number] },
          { label: "TIER S COUNT", value: String(board.rows.filter((r) => r.tier === "S").length), color: [16, 185, 129] as [number, number, number] },
          { label: "TOP IMPLIED VALUE", value: `$${Math.round(board.rows[0]?.impliedValueUsd ?? 0)}`, color: [167, 139, 250] as [number, number, number] }
        ];
        cards.forEach((card, idx) => {
          const x = 28 + idx * 290;
          c.fillRect(x, 126, 274, 110, [17, 24, 39]);
          c.drawText(x + 18, 146, card.label, [143, 163, 196], 2);
          c.drawText(x + 18, 184, card.value, card.color, 3);
        });

        c.fillRect(28, 258, 1144, 434, [17, 24, 39]);
        c.drawText(48, 278, "TOP 8 PROTOCOLS BY IMPLIED LAUNCH VALUE", [229, 236, 246], 2);
        const maxVal = Math.max(1, board.rows[0]?.impliedValueUsd ?? 1);
        board.rows.slice(0, 8).forEach((row, idx) => {
          const y = 320 + idx * 44;
          c.drawText(48, y + 6, `#${row.rank} ${row.name.slice(0, 18)}`, [229, 236, 246], 2);
          c.drawText(390, y + 6, `${row.category.toUpperCase()} / ${row.chain.slice(0, 8)}`, [143, 163, 196], 2);
          const barW = Math.max(24, Math.round((row.impliedValueUsd / maxVal) * 420));
          c.fillRect(610, y + 6, barW, 18, [16, 185, 129]);
          c.drawText(1048, y + 6, `$${Math.round(row.impliedValueUsd)}`, [34, 211, 238], 2);
        });
        return c.toPngBuffer();
      }
    },
    {
      name: "02-leaderboard.png",
      build: () => {
        const c = new RasterCanvas(1200, 720, [9, 13, 22]);
        c.fillRect(28, 24, 1144, 68, [17, 24, 39]);
        c.drawText(48, 44, "RANKED LAUNCH LEADERBOARD // TOP 12", [34, 211, 238], 3);
        c.fillRect(28, 108, 1144, 586, [17, 24, 39]);
        c.fillRect(28, 108, 1144, 40, [23, 32, 51]);
        c.drawText(48, 120, "RANK  PROTOCOL              SECTOR   CHAIN     IMPLIED VAL   FDV EST", [143, 163, 196], 2);
        board.rows.slice(0, 12).forEach((r, idx) => {
          const y = 162 + idx * 42;
          if (idx % 2 === 1) {
            c.fillRect(36, y - 4, 1128, 36, [20, 29, 46]);
          }
          const fdvM = `${Math.round(r.impliedFdvUsd / 1_000_000)}M`;
          const line = `#${String(r.rank).padEnd(4)} ${r.name.slice(0, 19).padEnd(20)} ${r.category.slice(0, 7).padEnd(8)} ${r.chain.slice(0, 8).padEnd(9)} $${String(Math.round(r.impliedValueUsd)).padEnd(10)} $${fdvM}`;
          c.drawText(48, y + 6, line, idx < 3 ? [245, 158, 11] : [229, 236, 246], 2);
        });
        return c.toPngBuffer();
      }
    },
    {
      name: "03-farming-playbook.png",
      build: () => {
        const c = new RasterCanvas(1200, 720, [9, 13, 22]);
        const lead = board.rows[0];
        c.fillRect(28, 24, 1144, 72, [17, 24, 39]);
        c.drawText(48, 44, `FARMING PLAYBOOK // ${lead ? lead.name.slice(0, 22) : "TOP PROTOCOL"}`, [16, 185, 129], 3);
        c.fillRect(28, 114, 1144, 580, [17, 24, 39]);
        if (lead) {
          c.drawText(48, 138, `TIER ${lead.tier}  CONFIDENCE ${lead.confidenceScore}%  IMPLIED VALUE $${Math.round(lead.impliedValueUsd)}`, [245, 158, 11], 2);
          lead.farmSteps.slice(0, 7).forEach((step, idx) => {
            const y = 186 + idx * 70;
            c.fillRect(48, y, 1104, 54, [23, 32, 51]);
            c.fillRect(48, y, 42, 54, [34, 211, 238]);
            c.drawText(62, y + 18, String(idx + 1), [9, 13, 22], 2);
            c.drawText(106, y + 18, step.slice(0, 74), [229, 236, 246], 2);
          });
        }
        return c.toPngBuffer();
      }
    }
  ];

  const written: string[] = [];
  for (const item of files) {
    const target = path.join(screenshotsDir, item.name);
    fs.writeFileSync(target, item.build());
    written.push(path.posix.join("screenshots", item.name));
  }
  return written;
}

function resolveSnapshotPath(explicitPath?: string): string | null {
  const candidates = [
    explicitPath,
    process.env.SNAPSHOT_PATH,
    process.argv[2],
    "/input/snapshot.json",
    "/snapshot.json",
    path.resolve(process.cwd(), "snapshot.json"),
    path.resolve(process.cwd(), "input/snapshot.json")
  ].filter((x): x is string => Boolean(x && x.trim().length > 0));

  for (const p of candidates) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      return p;
    }
  }
  return null;
}

export async function runPipeline(snapshotPath?: string, outputDir?: string): Promise<DossierOutput> {
  const resolvedOutput = outputDir ?? process.env.OUTPUT_DIR ?? (fs.existsSync("/output") ? "/output" : path.resolve(process.cwd(), "output"));
  const resolvedInput = resolveSnapshotPath(snapshotPath);

  let rawText = "";
  let parsed: { protocols: ProtocolSnapshot[]; watchlist: string[] };

  if (resolvedInput) {
    rawText = fs.readFileSync(resolvedInput, "utf8");
    parsed = parseSnapshot(JSON.parse(rawText));
  } else {
    parsed = generateDeterministicFallbackSnapshot(140);
    rawText = JSON.stringify(parsed);
  }

  const snapshotHash = crypto.createHash("sha256").update(rawText).digest("hex");
  const board = buildBoard(parsed.protocols, parsed.watchlist, snapshotHash);

  const dashboardDir = path.join(resolvedOutput, "dashboard");
  const screenshotsDir = path.join(resolvedOutput, "screenshots");
  fs.mkdirSync(dashboardDir, { recursive: true });
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const html = renderDashboardHtml(board);
  const indexHtmlPath = path.join(dashboardDir, "index.html");
  fs.writeFileSync(indexHtmlPath, html, "utf8");

  const boardPath = path.join(resolvedOutput, "board.json");
  fs.writeFileSync(boardPath, JSON.stringify(board, null, 2), "utf8");

  const screenshots = renderPngScreenshots(board, screenshotsDir);

  const dossier: DossierOutput = {
    schemaVersion: "dossier/v1",
    slug: "token-radar-01",
    snapshotHash,
    boardRowCount: board.rows.length,
    dashboardFiles: ["dashboard/index.html"],
    dashboardBytes: Buffer.byteLength(html, "utf8"),
    screenshots,
    methodologySummary: board.methodology,
    topProtocols: board.rows.slice(0, 10).map((r) => ({
      rank: r.rank,
      name: r.name,
      category: r.category,
      impliedValueUsd: r.impliedValueUsd,
      tier: r.tier
    }))
  };

  fs.writeFileSync(path.join(resolvedOutput, "dossier.json"), JSON.stringify(dossier, null, 2), "utf8");
  return dossier;
}

export async function main(): Promise<void> {
  const dossier = await runPipeline();
  process.stdout.write(JSON.stringify({ ok: true, slug: dossier.slug, rows: dossier.boardRowCount, dashboardBytes: dossier.dashboardBytes, snapshotHash: dossier.snapshotHash }) + "\n");
}

if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  main().catch((err) => {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
