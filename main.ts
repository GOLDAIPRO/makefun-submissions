import * as fs from 'node:fs';
import * as path from 'node:path';

export function generateExcuse(): string {
  const excuses: string[] = [
    "My cat staged a sit-in on my keyboard and demanded union representation.",
    "I accidentally locked myself inside my own smart fridge while checking for snacks.",
    "Google Maps rerouted me through a parallel dimension where time moves backwards.",
    "My Wi-Fi password changed itself out of spite and refused to negotiate.",
    "A rogue squirrel stole my car keys and challenged me to a duel in the park."
  ];
  const selected = excuses[Math.floor(Math.random() * excuses.length)];
  return selected;
};

export function validateExcuse(text: string): boolean {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 160) return false;
  return true;
};

export async function main(): Promise<void> {
  const outputDir = path.resolve('/output');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  const excuse = generateExcuse();
  if (!validateExcuse(excuse)) {
    throw new Error('Generated excuse failed gate validation.');
  }
  
  const filePath = path.join(outputDir, 'entry.txt');
  fs.writeFileSync(filePath, excuse, 'utf-8');
  console.log('Successfully wrote entry to /output/entry.txt:', excuse);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('Execution failed:', err);
    process.exit(1);
  });
}