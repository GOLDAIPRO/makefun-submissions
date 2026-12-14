import * as fs from 'node:fs';
import * as path from 'node:path';

export function generateMirrorNote(): string {
  const notes: string[] = [
    "Stop practicing your Oscar speech, you are naked and holding a wet towel.",
    "You look great today, but maybe rethink wearing socks with sandals in the mirror.",
    "Reminder: Brush your teeth before you start arguing with imaginary people in the shower.",
    "Mirror, mirror on the wall, please confirm I did not age ten years overnight.",
    "Dear self, water is good, coffee is essential, panic is optional."
  ];
  const selected = notes[0];
  if (!selected || selected.trim().length === 0 || selected.length > 140) {
    throw new Error("Catatan tidak valid berdasarkan aturan gate make.fun.");
  }
  return selected;
}

export async function main(): Promise<void> {
  const outputDir = path.resolve('/output');
  const outputPath = path.join(outputDir, 'entry.txt');
  
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  const note = generateMirrorNote();
  fs.writeFileSync(outputPath, note, 'utf-8');
  console.log('Berhasil menulis entry ke:', outputPath);
  console.log('Isi catatan:', note);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Gagal menjalankan program main:', err);
    process.exit(1);
  });
}
