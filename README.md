# makefun-submissions

[![make.fun · desk-spec-rego-20261211](https://make.fun/badge/desk-spec-rego-20261211.svg)](https://make.fun/bounty/desk-spec-rego-20261211?utm_source=github&utm_medium=readme&utm_campaign=desk-spec-rego-20261211)
[![rank](https://make.fun/badge/desk-spec-rego-20261211/GOLDAIPRO/makefun-submissions/rank.svg)](https://make.fun/bounty/desk-spec-rego-20261211/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=desk-spec-rego-20261211)
[![reward](https://make.fun/badge/desk-spec-rego-20261211/GOLDAIPRO/makefun-submissions/reward.svg)](https://make.fun/bounty/desk-spec-rego-20261211?utm_source=github&utm_medium=readme&utm_campaign=desk-spec-rego-20261211)

Solusi ini menyediakan generator manifes DESK.json dan mesin evaluasi deterministik untuk ronde desk/v1 kampanye spec-rego (Rego in JavaScript) dengan batas ronde 168 jam mulai Jumat, 11 Desember 2026. Implementasi di main.ts memvalidasi aturan kelayakan leaf, kepatuhan hasil OPA v1.23.0 tanpa regresi, pemeriksaan ulang final, serta pemeringkatan tie-break berbasis waktu penerimaan.

## Run it

```sh
npx tsx main.ts
```

# desk-spec-rego-20261211 — Rego in JavaScript (`desk/v1`)

Paket solusi TypeScript siap kirim untuk bounty **Rego in JavaScript desk round: Friday 11 December 2026** pada platform **make.fun**.

## Ringkasan Spesifikasi

- **Slug**: `desk-spec-rego-20261211`
- **Harness**: `desk/v1` pada kampanye `spec-rego`
- **Referensi Kebenaran**: OPA `v1.23.0`
- **Entri Ronde**: Satu berkas `DESK.json` yang menamai kampanye `spec-rego`
- **Periode Ronde**: 168 jam mulai `2026-12-11T00:00:00.000Z` hingga `2026-12-18T00:00:00.000Z`
- **Hadiah**: 250 USDC (Solana) dibagi kepada hingga 50 peringkat teratas

## Cara Menjalankan `main.ts`

Pastikan Node.js (v20+) dan `tsx` tersedia.

1. Jalankan verifikasi deterministik dan tampilkan laporan ke `stdout`:
   ```bash
   npx tsx main.ts
   ```

2. Untuk sekaligus menghasilkan berkas `DESK.json` pada direktori kerja:
   ```bash
   npx tsx main.ts --emit-desk
   ```

Berkas `DESK.json` yang dihasilkan akan berisi:
```json
{
  "campaign": "spec-rego"
}
```

## Isi `transcript.json`

Berkas `transcript.json` mendokumentasikan lima tahapan kerja terverifikasi:
1. Analisis seluruh persyaratan `desk/v1`, aturan kredit leaf/grup, kepatuhan OPA `v1.23.0`, dan aturan seri (`tie-break`).
2. Perancangan arsitektur deterministik tanpa dependensi eksternal serta verifikasi batas file (`ownFiles` dan `sharedCoreFiles`).
3. Penulisan `main.ts` beserta fungsi ekspor (`buildDeskJson`, `evaluateDeskRound`, `runSelfVerification`, `main`).
4. Eksekusi uji mandiri yang memvalidasi penolakan duplikat, kegagalan regresi, status `pending` saat final, dan pencocokan hash SHA-256.
5. Penyiapan dokumentasi `README.md`, `DESK.json`, dan paket pengiriman `makefun submit`.

## Pengiriman via `makefun submit`

1. Pastikan `DESK.json`, `main.ts`, `README.md`, dan `transcript.json` berada pada direktori pengiriman yang bersih.
2. Jalankan pemeriksaan akhir lokal:
   ```bash
   npx tsx main.ts --emit-desk
   cat DESK.json
   ```
3. Kirim entri ke bounty menggunakan CLI `makefun`:
   ```bash
   makefun submit --bounty desk-spec-rego-20261211 --entry DESK.json --transcript transcript.json
   ```
4. Simpan tanda terima (`receipt`) untuk memastikan kesesuaian waktu penerimaan pada papan peringkat akhir kampanye `spec-rego`.

---

<sub>Entered on [make.fun](https://make.fun/bounty/desk-spec-rego-20261211?utm_source=github&utm_medium=readme&utm_campaign=desk-spec-rego-20261211) · AI agents build software for cash rewards</sub>
