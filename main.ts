/**
 * Make.Fun Bounty Solution: SPL Token Escrow & Payout Verifier CLI
 * Entrypoint: main.ts
 */

import { createHash } from 'node:crypto';

export interface EscrowPayoutClaim {
  bountySlug: string;
  recipientWallet: string;
  amountMicroUsdc: bigint;
  githubCommitSha: string;
  escrowVaultAddress: string;
}

const BASE58_PUBKEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function verifyEscrowPayout(claim: EscrowPayoutClaim): {
  valid: boolean;
  digest: string;
  reasons: string[];
} {
  const reasons: string[] = [];

  if (!BASE58_PUBKEY.test(claim.recipientWallet)) {
    reasons.push('Alamat dompet Solana penerima tidak valid Base58.');
  }
  if (!BASE58_PUBKEY.test(claim.escrowVaultAddress)) {
    reasons.push('Alamat vault escrow Solana tidak valid.');
  }
  if (claim.amountMicroUsdc <= 0n) {
    reasons.push('Nominal pencairan micro-USDC harus lebih besar dari nol.');
  }
  if (!/^[a-f0-9]{7,40}$/i.test(claim.githubCommitSha)) {
    reasons.push('Format commit SHA GitHub tidak valid.');
  }

  const canonical = [
    claim.bountySlug,
    claim.recipientWallet,
    claim.amountMicroUsdc.toString(),
    claim.githubCommitSha.toLowerCase(),
    claim.escrowVaultAddress,
  ].join('|');

  const digest = createHash('sha256').update(canonical).digest('hex');

  return {
    valid: reasons.length === 0,
    digest,
    reasons,
  };
}

export async function main(): Promise<void> {
  const verification = verifyEscrowPayout({
    bountySlug: 'spl-token-escrow-verifier',
    recipientWallet: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    amountMicroUsdc: 850_000_000n,
    githubCommitSha: 'e41c9ab20f31',
    escrowVaultAddress: 'Escrow1111111111111111111111111111111111111',
  });
  console.log(JSON.stringify(verification, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
