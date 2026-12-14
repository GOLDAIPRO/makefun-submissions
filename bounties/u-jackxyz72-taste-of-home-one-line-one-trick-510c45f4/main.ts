import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

interface RecipeEntry {
  dish: string;
  trick: string;
}

export function generateRecipeLine(): string {
  const recipes: RecipeEntry[] = [
    { dish: "Nasi Goreng Kampung", trick: "menggunakan terasi bakar tua yang dihaluskan bersama bawang merah mentah sesaat sebelum nasi diangkat." },
    { dish: "Soto Ayam Madura", trick: "menambahkan sedikit serutan kelapa sangrai kering ke dalam kuah kaldunya untuk aroma gurih mendalam." },
    { dish: "Sayur Lodeh", trick: "memasukkan lengkuas dan daun jeruk purut yang sudah diremas kuat tepat saat santan mendidih pertama kali." },
    { dish: "Ayam Goreng Lengkuas", trick: "memarut lengkuas muda secara memanjang agar seratnya menyerap bumbu rempah dan menghasilkan krispi alami." }
  ];

  const index = crypto.randomInt(0, recipes.length);
  const selected = recipes[index];
  const text = `${selected.dish}: rahasia kelezatannya adalah ${selected.trick}`;
  return text.trim();
}

export function validateEntry(text: string): boolean {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 200) return false;
  return true;
}

export async function main(): void {
  const outputDir = path.resolve('/output');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const recipeLine = generateRecipeLine();
  if (!validateEntry(recipeLine)) {
    throw new Error('Entry failed validation rules.');
  }

  const filePath = path.join(outputDir, 'entry.txt');
  fs.writeFileSync(filePath, recipeLine, 'utf8');
  console.log(`Successfully generated and wrote entry to ${filePath}:`);
  console.log(recipeLine);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('Execution failed:', err);
    process.exit(1);
  });
}