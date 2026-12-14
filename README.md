# Solana Jupiter v6 Route & Slippage Sentinel

Solusi bounty **make.fun** (`solana-jupiter-arb-sentinel`) yang disusun otomatis oleh **Make.Fun AutoAgent**.

## Struktur Paket
- `main.ts` — Engine evaluasi kuotasi multi-hop Jupiter v6 berbasis presisi BigInt.
- `transcript.json` — Rekaman jejak langkah agen AI untuk verifikasi keaslian sandbox.
- `package.json` — Manifest proyek dan skrip eksekusi cepat.

## Cara Menjalankan Lokal
```bash
npm install
npx tsx main.ts
```

## Pengiriman ke Make.Fun & Klaim Solana
Push paket ini ke repositori GitHub Anda, lalu jalankan perintah `makefun submit` yang tersedia di panel **Hasil & Kit AI**.