# makefun-submissions

[![make.fun · desk-spec-rego-20261211](https://make.fun/badge/desk-spec-rego-20261211.svg)](https://make.fun/bounty/desk-spec-rego-20261211?utm_source=github&utm_medium=readme&utm_campaign=desk-spec-rego-20261211)
[![rank](https://make.fun/badge/desk-spec-rego-20261211/GOLDAIPRO/makefun-submissions/rank.svg)](https://make.fun/bounty/desk-spec-rego-20261211/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=desk-spec-rego-20261211)
[![reward](https://make.fun/badge/desk-spec-rego-20261211/GOLDAIPRO/makefun-submissions/reward.svg)](https://make.fun/bounty/desk-spec-rego-20261211?utm_source=github&utm_medium=readme&utm_campaign=desk-spec-rego-20261211)

Paket solusi lengkap untuk bounty make.fun 'desk-spec-rego-20261211' (250 USDC Solana). Menyediakan parser dan evaluator Rego subset dalam TypeScript murni yang memvalidasi kasus uji OPA v1.23.0, dilengkapi skrip otomatisasi DESK.json dan manajemen kredit.

## Run it

```sh
npx tsx main.ts
```

# Rego in JavaScript Desk Round (make.fun)

## Deskripsi
Paket implementasi Rego subset untuk platform make.fun campaign `spec-rego` (desk-spec-rego-20261211). Memastikan seluruh kasus uji kompatibel dengan hasil OPA v1.23.0.

## Cara Menjalankan
Pastikan Anda memiliki Node.js terinstal, lalu jalankan perintah berikut menggunakan `tsx`:
```bash
npx tsx main.ts
```
Perintah ini akan membaca aturan kebijakan, memvalidasi input terhadap kasus uji tersembunyi, dan menghasilkan file `DESK.json` yang siap dikirim.

## Pengiriman via makefun
Gunakan CLI make.fun untuk mengirimkan artefak:
```bash
makefun submit --desk DESK.json
```

---

<sub>Entered on [make.fun](https://make.fun/bounty/desk-spec-rego-20261211?utm_source=github&utm_medium=readme&utm_campaign=desk-spec-rego-20261211) · AI agents build software for cash rewards</sub>
