# Token Launch Radar (`token-radar-01`)

Solusi deterministik untuk bounty **Build the best token launch radar** pada platform **make.fun** (`program/v1`).

## Fitur Utama
- **Deterministik Penuh**: Memproses *sealed snapshot* tanpa `Date.now()`, `Math.random()`, atau panggilan jaringan. Dua kali eksekusi menghasilkan byte keluaran yang identik.
- **Model Valuasi Tersirat**: Menggabungkan TVL tertimbang kategori, volume 30 hari, pendanaan VC, pengguna aktif, usia protokol, program poin, jumlah audit, serta bobot *watchlist*.
- **Playbook Farming Terstruktur**: Setiap protokol dilengkapi 4–8 langkah aksi spesifik sektor/chain untuk memaksimalkan peluang alokasi token.
- **Dashboard Offline & Bebas Alamat Jaringan**: `dashboard/index.html` berukuran kompak (< 40 KiB, jauh di bawah batas 65.536 byte untuk AI judge serta gate 4 MiB / 400 file) tanpa referensi URL eksternal.
- **Tangkapan Layar PNG Rasterized**: Menghasilkan 3 file PNG (`01-overview.png`, `02-leaderboard.png`, `03-farming-playbook.png`) menggunakan encoder `node:zlib` murni tanpa browser headless.

## Cara Menjalankan `main.ts`

Pastikan Node.js (>= 18) dan `tsx` tersedia:

```bash
# Menjalankan dengan snapshot standar (/input/snapshot.json) dan output (/output)
npx tsx main.ts

# Atau menentukan path snapshot dan direktori output secara eksplisit
SNAPSHOT_PATH=./snapshot.json OUTPUT_DIR=./output npx tsx main.ts
```

## Struktur Keluaran (`/output`)
- `board.json` — Peringkat 100–4000 protokol tanpa token beserta `impliedValueUsd` dan `farmSteps`.
- `dashboard/index.html` — Dashboard interaktif offline (pencarian, filter kategori/tier, toggle watchlist, dan panel playbook).
- `screenshots/*.png` — Tiga tangkapan layar PNG beresolusi `1200x720` yang deterministik.
- `dossier.json` — Ringkasan artefak untuk juri AI dan verifikasi *gate*.

## Verifikasi Determinisme
```bash
OUTPUT_DIR=./out1 npx tsx main.ts
OUTPUT_DIR=./out2 npx tsx main.ts
diff -r ./out1 ./out2
```

## `transcript.json` & Pengiriman via `makefun submit`
File `transcript.json` berisi log terstruktur proses analisis, perancangan arsitektur, implementasi `main.ts`, verifikasi gate/determinisme, dan pengemasan akhir.

```bash
makefun submit \
  --bounty token-radar-01 \
  --entry main.ts \
  --readme README.md \
  --transcript transcript.json
```