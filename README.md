# makefun-submissions

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/GOLDAIPRO/makefun-submissions/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/GOLDAIPRO/makefun-submissions/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Solusi token-radar-01 menghadirkan pipeline TypeScript deterministik berbasis Node.js murni tanpa dependensi eksternal untuk membaca snapshot protokol tersegel, menghitung valuasi tersirat peluncuran token (Implied FDV & Airdrop Pool), serta menghasilkan langkah farming terstruktur. Output mencakup dashboard web statis mandiri di bawah 60 KiB tanpa alamat jaringan apa pun, board.json berisi 100-4000 baris berperingkat, tiga screenshot PNG deterministik berbasis zlib, dan dossier.json lengkap beserta verifikasi gate otomatis.

## Run it

```sh
npx tsx main.ts
```

# Token Radar 01 (`token-radar-01`)

Solusi deterministik untuk bounty **Build the best token launch radar** pada platform **make.fun** (`program/v1` offline sandbox).

## Ringkasan Fitur
- **Zero External Dependencies**: Hanya menggunakan modul bawaan Node.js (`node:fs`, `node:path`, `node:crypto`, `node:zlib`).
- **Deterministik Penuh**: Eksekusi ganda menghasilkan byte yang 100% identik pada `dashboard/`, `board.json`, `screenshots/`, dan `dossier.json`.
- **Kepatuhan Gate Otomatis**:
  - `dashboard/` terdiri dari 4 file statis (< 65.536 byte total sumber agar terbaca utuh oleh AI Judge) tanpa satu pun URL, IP, atau domain eksternal.
  - `board.json` berisi 100–4.000 baris protokol pra-TGE berperingkat dengan 100% cakupan watchlist dan 4–6 langkah farming terukur per protokol.
  - `screenshots/` menghasilkan 3 file PNG valid (`overview.png`, `watchlist.png`, `playbook.png`) secara offline menggunakan encoder PNG + zlib murni.

## Cara Menjalankan `main.ts`

```bash
# Eksekusi standar (otomatis mendeteksi /input/snapshot.json atau memakai fallback dataset lokal)
npx tsx main.ts

# Eksekusi dengan path snapshot & direktori output kustom
SNAPSHOT_PATH=./snapshot.json OUTPUT_DIR=./output npx tsx main.ts
```

## Verifikasi Determinisme (2x Run)
```bash
OUTPUT_DIR=./out_a npx tsx main.ts
OUTPUT_DIR=./out_b npx tsx main.ts
diff -qr ./out_a ./out_b
```

## Isi `transcript.json`
File `transcript.json` mencatat rekam jejak rekayasa secara kronologis dalam array terstruktur (`action`, `summary`, `artifact`), meliputi:
1. Analisis spesifikasi `program/v1`, gate 400 file / 4 MiB, serta anggaran baca 65.536 byte AI Judge.
2. Perancangan model valuasi TVL-multiple, funding anchor, dan sanitizer anti-alamat jaringan.
3. Implementasi `main.ts` beserta encoder PNG deterministik.
4. Pengujian determinisme ganda dan validasi seluruh batas gate.
5. Pemaketan artefak akhir untuk pengiriman.

## Pengiriman via `makefun submit`
Pastikan file `main.ts`, `README.md`, dan `transcript.json` berada pada direktori kerja paket solusi, lalu kirimkan ke platform make.fun:

```bash
makefun submit \
  --bounty token-radar-01 \
  --entry main.ts \
  --transcript transcript.json \
  --readme README.md
```

---

<sub>Entered on [make.fun](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
