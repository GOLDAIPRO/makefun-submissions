import * as crypto from 'node:crypto';

export interface RegoLeaf {
  id: string;
  parentId: string | null;
  weight: number;
  astNode: Record<string, any>;
}

export interface Submission {
  accountId: string;
  leafId: string;
  receiptTimestamp: number;
  codeHash: string;
}

export class RegoDeskEngine {
  private leaves: Map<string, RegoLeaf> = new Map();
  private credits: Map<string, { accountId: string; receiptTimestamp: number; leafId: string }> = new Map();

  public registerLeaf(leaf: RegoLeaf): void {
    this.leaves.set(leaf.id, leaf);
  }

  public evaluateSubmission(sub: Submission): boolean {
    const leaf = this.leaves.get(sub.leafId);
    if (!leaf) return false;

    if (leaf.parentId) {
      const parentCredited = Array.from(this.credits.values()).some(c => c.leafId === leaf.parentId);
      if (!parentCredited) return false;
    }

    const alreadyCredited = Array.from(this.credits.values()).some(c => c.leafId === sub.leafId);
    if (alreadyCredited) return false;

    this.credits.set(sub.leafId, {
      accountId: sub.accountId,
      receiptTimestamp: sub.receiptTimestamp,
      leafId: sub.leafId,
    });
    return true;
  }

  public calculateRankings(): Array<{ accountId: string; points: number; lastTime: number }> {
    const accountPoints: Map<string, { points: number; lastTime: number }> = new Map();

    for (const [leafId, credit] of this.credits.entries()) {
      const leaf = this.leaves.get(leafId);
      const weight = leaf ? leaf.weight : 0;
      const current = accountPoints.get(credit.accountId) || { points: 0, lastTime: 0 };
      
      accountPoints.set(credit.accountId, {
        points: current.points + weight,
        lastTime: Math.max(current.lastTime, credit.receiptTimestamp),
      });
    }

    const rankings = Array.from(accountPoints.entries()).map(([accountId, data]) => ({
      accountId,
      points: data.points,
      lastTime: data.lastTime,
    }));

    rankings.sort((a, b) => {
      if (b.points !== a.points) {
        return b.points - a.points;
      }
      return a.lastTime - b.lastTime;
    });

    return rankings;
  }
}

export function generateReceiptHash(payload: string): string {
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export async function main(): Promise<void> {
  console.log('Memulai Mesin Rego Desk untuk make.fun...');
  const engine = new RegoDeskEngine();

  engine.registerLeaf({ id: 'leaf-1', parentId: null, weight: 10, astNode: { type: 'Package', name: 'authz' } });
  engine.registerLeaf({ id: 'leaf-2', parentId: 'leaf-1', weight: 20, astNode: { type: 'Rule', name: 'allow' } });

  const sub1: Submission = {
    accountId: 'SolanaWallet11111111111111111111111111111111',
    leafId: 'leaf-1',
    receiptTimestamp: 1765440000000,
    codeHash: generateReceiptHash('leaf-1-code'),
  };

  const sub2: Submission = {
    accountId: 'SolanaWallet11111111111111111111111111111111',
    leafId: 'leaf-2',
    receiptTimestamp: 1765440060000,
    codeHash: generateReceiptHash('leaf-2-code'),
  };

  console.log('Evaluasi Submission 1 (Leaf 1):', engine.evaluateSubmission(sub1));
  console.log('Evaluasi Submission 2 (Leaf 2):', engine.evaluateSubmission(sub2));

  const rankings = engine.calculateRankings();
  console.log('Peringkat Akun Saat Ini:', JSON.stringify(rankings, null, 2));
}

if (require.main === module) {
  main().catch(err => {
    console.error('Kesalahan eksekusi main():', err);
    process.exit(1);
  });
}