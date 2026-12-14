# Token Launch Radar (`token-radar-01`)

Solusi deterministik berbasis TypeScript murni (`node:fs`, `node:path`, `node:crypto`, `node:zlib`) untuk bounty **Build the best token launch radar** pada platform **make.fun**.

## Cara Menjalankan `main.ts`

Pastikan Node.js >= 20 dan `tsx` tersedia:

```bash
npx tsx main.ts
```

Secara default di dalam sandbox `program/v1`, `main.ts` membaca snapshot tersegel dari `/input/snapshot.json` (atau file `.json` pertama pada `/input`) dan menulis seluruh artefak ke `/output`. Untuk pengujian lokal dengan path kustom:

```bash
SNAPSHOT_PATH=./sample-snapshot.json OUTPUT_DIR=./output npx tsx main.ts
```

Atau melalui argumen CLI:

```bash
npx tsx main.ts ./sample-snapshot.json ./output
```

### Verifikasi Determinisme Dua Kali Run

```bash
OUTPUT_DIR=./run1 npx tsx main.ts
OUTPUT_DIR=./run2 npx tsx main.ts
diff -qr ./run1 ./run2
```

Kedua eksekusi menghasilkan byte dan hash SHA-256 yang identik pada `board.json`, `dashboard/`, `screenshots/`, dan `dossier.json`.

## Struktur Output

- `/output/board.json` — Peringkat 100–4000 protokol pra-token berdasarkan *Implied Launch Value*, mencakup 100% watchlist beserta 3–12 langkah farming spesifik.
- `/output/dashboard/` — Dashboard web offline (`index.html`, `styles.css`, `app.js`), total ukuran < 65.536 byte, tanpa alamat jaringan apa pun.
- `/output/screenshots/` — 3 tangkapan layar PNG 960x540 (`01-overview.png`, `02-leaderboard.png`, `03-playbook.png`) yang dirender deterministik.
- `/output/dossier.json` — Ringkasan metodologi, hasil gate check, dan digest SHA-256.

## Isi `transcript.json`

File `transcript.json` menyimpan log langkah terstruktur pengembangan solusi (`transcriptSteps`) yang mencakup:
1. Analisis spesifikasi sandbox `program/v1`, gate check, dan mekanisme penjurian *superbot*.
2. Desain arsitektur model valuasi tersirat dan pipeline bebas jaringan.
3. Implementasi `main.ts` dengan modul bawaan Node.js.
4. Verifikasi determinisme dua kali run serta batas ukuran/konten.
5. Pengemasan akhir untuk pengiriman.

## Pengiriman via `makefun submit`

Setelah memverifikasi seluruh pengujian lokal lulus dan `main.ts` berada di direktori kerja:

```bash
makefun submit --bounty token-radar-01 --entry main.ts --transcript transcript.json
```
