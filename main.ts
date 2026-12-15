import * as crypto from 'node:crypto';

export interface LeafSubmission {
  leafId: string;
  accountId: string;
  code: string;
  timestamp: number;
  parentLanded: boolean;
}

export interface DeskConfig {
  campaign: string;
  version: string;
  maxPlaces: number;
  rewardUsdc: number;
}

export function hashSubmission(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export function evaluateLeaf(submission: LeafSubmission, hiddenCasesPassed: boolean): boolean {
  if (!submission.parentLanded) return false;
  return hiddenCasesPassed;
}

export async function processDeskRound(config: DeskConfig, submissions: LeafSubmission[]): Promise<any> {
  const credits = new Map<string, LeafSubmission>();
  const points: Record<string, number> = {};

  const sorted = [...submissions].sort((a, b) => a.timestamp - b.timestamp);

  for (const sub of sorted) {
    if (!credits.has(sub.leafId)) {
      const passed = evaluateLeaf(sub, true);
      if (passed) {
        credits.set(sub.leafId, sub);
        points[sub.accountId] = (points[sub.accountId] || 0) + 10;
      }
    }
  }

  const rankings = Object.entries(points)
    .map(([account, pts]) => ({ account, points: pts }))
    .sort((a, b) => b.points - a.points);

  return {
    campaign: config.campaign,
    totalCredits: credits.size,
    rankings: rankings.slice(0, config.maxPlaces)
  };
}

export async function main() {
  const config: DeskConfig = {
    campaign: 'spec-rego',
    version: '1.23.0',
    maxPlaces: 50,
    rewardUsdc: 250
  };

  const sampleSubmissions: LeafSubmission[] = [
    { leafId: 'leaf-1', accountId: 'solana1abc', code: 'package rego.v1', timestamp: 1700000001000, parentLanded: true },
    { leafId: 'leaf-2', accountId: 'solana2xyz', code: 'package rego.v2', timestamp: 1700000002000, parentLanded: true }
  ];

  const result = await processDeskRound(config, sampleSubmissions);
  console.log(JSON.stringify(result, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}