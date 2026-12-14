/**
 * Make.Fun Bounty Solution: Solana Jupiter v6 Route & Slippage Sentinel
 * Entrypoint: main.ts
 */

export interface QuoteHop {
  dexLabel: string;
  inputMint: string;
  outputMint: string;
  inAmountAtomic: bigint;
  outAmountAtomic: bigint;
  feeBps: number;
}

export interface RouteEvaluation {
  routeId: string;
  netOutputUsdc: number;
  estimatedPriceImpactBps: number;
  mevRiskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  recommended: boolean;
  evaluatedAt: string;
}

export function evaluateJupiterRoute(
  routeId: string,
  hops: QuoteHop[],
  benchmarkOutAtomic: bigint,
  maxSlippageBps = 50,
): RouteEvaluation {
  if (hops.length === 0) {
    throw new Error('Route must include at least one liquidity hop.');
  }

  const finalOut = hops[hops.length - 1].outAmountAtomic;
  const totalFeesBps = hops.reduce((acc, hop) => acc + hop.feeBps, 0);
  const deltaAtomic = benchmarkOutAtomic > finalOut ? benchmarkOutAtomic - finalOut : 0n;
  const impactBps =
    benchmarkOutAtomic > 0n ? Number((deltaAtomic * 10000n) / benchmarkOutAtomic) : 0;

  const mevRiskLevel: RouteEvaluation['mevRiskLevel'] =
    impactBps > maxSlippageBps * 2 ? 'HIGH' : impactBps > maxSlippageBps ? 'MEDIUM' : 'LOW';

  return {
    routeId,
    netOutputUsdc: Number(finalOut) / 1_000_000,
    estimatedPriceImpactBps: impactBps + totalFeesBps,
    mevRiskLevel,
    recommended: mevRiskLevel === 'LOW' && impactBps <= maxSlippageBps,
    evaluatedAt: new Date().toISOString(),
  };
}

export async function main(): Promise<void> {
  const sampleHops: QuoteHop[] = [
    {
      dexLabel: 'Whirlpool SOL/USDC',
      inputMint: 'So11111111111111111111111111111111111111112',
      outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      inAmountAtomic: 10_000_000_000n,
      outAmountAtomic: 1_842_500_000n,
      feeBps: 4,
    },
  ];

  const report = evaluateJupiterRoute('jup-v6-direct-sol-usdc', sampleHops, 1_845_000_000n, 40);
  console.log(JSON.stringify({ status: 'ok', report }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('Sentinel execution error:', err);
    process.exit(1);
  });
}
