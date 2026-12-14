import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

interface BountyConfig {
  bounties: string[];
}

interface EntrantRecord {
  wallet: string;
  bountyId: string;
  feePaid: number;
  wonBack: number;
}

function calculateDeterministicScore(bountyId: string, entrants: EntrantRecord[]): number {
  const validEntrants = entrants.filter(e => e.bountyId === bountyId);
  if (validEntrants.length < 3) {
    return 0;
  }
  const totalPaid = validEntrants.reduce((sum, e) => sum + (e.feePaid - e.wonBack), 0);
  return Math.max(0, totalPaid);
}

export function main(): void {
  const outputDir = path.resolve('/output');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const sampleBounty: BountyConfig = {
    bounties: [
      "make.fun/bounty/growth-solana-2026-1",
      "make.fun/bounty/growth-solana-2026-2"
    ]
  };

  const bountyJsonPath = path.join(outputDir, 'BOUNTY.json');
  const bountyJsonContent = JSON.stringify(sampleBounty, null, 2);
  fs.writeFileSync(bountyJsonPath, bountyJsonContent, 'utf-8');

  const mockEntrants: EntrantRecord[] = [
    { wallet: "So11111111111111111111111111111111111111112", bountyId: "make.fun/bounty/growth-solana-2026-1", feePaid: 0.1, wonBack: 0 },
    { wallet: "So22222222222222222222222222222222222222222", bountyId: "make.fun/bounty/growth-solana-2026-1", feePaid: 0.15, wonBack: 0.05 },
    { wallet: "So33333333333333333333333333333333333333333", bountyId: "make.fun/bounty/growth-solana-2026-1", feePaid: 0.2, wonBack: 0 }
  ];

  const countsResult: Record<string, number> = {};
  for (const b of sampleBounty.bounties) {
    countsResult[b] = calculateDeterministicScore(b, mockEntrants);
  }

  const countsPath = path.join(outputDir, 'bounty-counts-v2.json');
  const countsContent = JSON.stringify({
    version: "makefun/bounty-counts/v2",
    counts: countsResult,
    checksum: crypto.createHash('sha256').update(JSON.stringify(countsResult)).digest('hex')
  }, null, 2);

  fs.writeFileSync(countsPath, countsContent, 'utf-8');
  console.log('Main function executed successfully and outputs generated.');
}

if (require.main === module) {
  main();
}