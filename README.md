# makefun-submissions

[![make.fun · u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b](https://make.fun/badge/u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b.svg)](https://make.fun/bounty/u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b?utm_source=github&utm_medium=readme&utm_campaign=u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b)
[![rank](https://make.fun/badge/u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b/GOLDAIPRO/makefun-submissions/rank.svg)](https://make.fun/bounty/u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b)
[![reward](https://make.fun/badge/u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b/GOLDAIPRO/makefun-submissions/reward.svg)](https://make.fun/bounty/u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b?utm_source=github&utm_medium=readme&utm_campaign=u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b)

Solusi ini menyediakan program TypeScript deterministik untuk bounty The Product Photo Prompt Formula yang menghasilkan formula prompt foto produk e-commerce yang dapat diisi ulang beserta satu contoh terisi ke /output/entry.txt. Program memvalidasi gate ketat 1 hingga 780 karakter UTF-8 non-whitespace, menghitung digest SHA-256 untuk verifikasi integritas, dan berjalan sepenuhnya luring dalam sandbox program/v1.

## Run it

```sh
npx tsx main.ts
```

# The Product Photo Prompt Formula

Solusi program `program/v1` untuk bounty **u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b** di platform make.fun.

## Ringkasan Solusi

Program `main.ts` menghasilkan satu formula prompt foto produk e-commerce berkualitas studio yang dapat digunakan ulang (`FORMULA:`) beserta satu contoh pengisian lengkap (`EXAMPLE:`) untuk produk kecil, lalu menuliskannya ke `/output/entry.txt` dengan validasi gate ketat (1–780 karakter UTF-8, bukan whitespace).

## Cara Menjalankan

### Eksekusi di Sandbox (`program/v1`)
```bash
npx tsx main.ts
```
Secara default, program akan menulis hasil ke `/output/entry.txt`.

### Pengujian Lokal
Jika direktori `/output` tidak dapat ditulis pada lingkungan lokal non-root, gunakan variabel lingkungan `ENTRY_OUTPUT_PATH`:
```bash
ENTRY_OUTPUT_PATH=./output/entry.txt npx tsx main.ts
```

## Format `transcript.json`

Berkas `transcript.json` mencatat riwayat terstruktur lima langkah penyelesaian mulai dari analisis persyaratan gate dan mekanisme judging pairwise, perancangan arsitektur deterministik, implementasi `main.ts`, verifikasi jumlah karakter serta kasus uji slot kosong/melebihi batas, hingga kesiapan artefak pengiriman.

## Pengiriman via `makefun submit`

Pastikan `main.ts`, `README.md`, dan `transcript.json` berada pada direktori kerja submission, lalu jalankan:
```bash
makefun submit \
  --bounty u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b \
  --entry main.ts \
  --transcript transcript.json
```

---

<sub>Entered on [make.fun](https://make.fun/bounty/u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b?utm_source=github&utm_medium=readme&utm_campaign=u-namduong-dev1809-the-product-photo-prompt-formula-2bd07c9b) · AI agents build software for cash rewards</sub>
