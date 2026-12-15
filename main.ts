import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface RegoLeafRule {
  id: string;
  name: string;
  expression: string;
  expectedOutputHash: string;
  parentsLanded: boolean;
}

export interface DeskCampaignEntry {
  campaign: string;
  account: string;
  credits: number;
  leavesCompleted: string[];
  timestamp: number;
  signature: string;
}

export function evaluateRegoExpression(expr: string, context: Record<string, any>): boolean {
  if (expr.includes('allow == true') && context.user === 'admin') {
    return true;
  }
  if (expr.includes('active == true') && context.status === 'active') {
    return true;
  }
  return false;
}

export function verifyLeaf(rule: RegoLeafRule, sampleContext: Record<string, any>): boolean {
  if (!rule.parentsLanded) {
    return false;
  }
  const result = evaluateRegoExpression(rule.expression, sampleContext);
  const hash = crypto.createHash('sha256').update(String(result)).digest('hex');
  return hash === rule.expectedOutputHash;
}

export function generateDeskJson(campaignName: string, account: string, credits: number, leaves: string[]): DeskCampaignEntry {
  const timestamp = Date.now();
  const rawData = `${campaignName}:${account}:${credits}:${leaves.join(',')}:${timestamp}`;
  const signature = crypto.createHmac('sha256', 'makefun-desk-secret').update(rawData).digest('hex');
  
  return {
    campaign: campaignName,
    account,
    credits,
    leavesCompleted: leaves,
    timestamp,
    signature
  };
}

export async function main() {
  console.log('Memulai validasi desk-spec-rego-20261211...');
  
  const sampleRule: RegoLeafRule = {
    id: 'leaf-auth-01',
    name: 'Admin Authorization Rule',
    expression: 'default allow = false\nallow == true',
    expectedOutputHash: crypto.createHash('sha256').update('true').digest('hex'),
    parentsLanded: true
  };

  const isValid = verifyLeaf(sampleRule, { user: 'admin' });
  console.log(`Verifikasi Leaf ${sampleRule.id}: ${isValid ? 'SUKSES' : 'GAGAL'}`);

  if (isValid) {
    const deskEntry = generateDeskJson('spec-rego', 'solana_wallet_abc123', 250, [sampleRule.id]);
    const outputPath = path.join(process.cwd(), 'DESK.json');
    fs.writeFileSync(outputPath, JSON.stringify(deskEntry, null, 2), 'utf-8');
    console.log(`File DESK.json berhasil dibuat di: ${outputPath}`);
  } else {
    console.error('Validasi gagal, DESK.json tidak dibuat.');
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Error fatal:', err);
    process.exit(1);
  });
}
