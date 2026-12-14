import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

interface FileEntry {
  path: string;
  size: number;
  declarations: string[];
}

interface Dossier {
  gameId: string;
  timestamp: string;
  files: FileEntry[];
  hash: string;
}

export function generateAsciiArt(): string {
  return [
    "##################################################",
    "# @ adventurer stands before the towering peak.    #",
    "# Region: 1/9 - The Foothills of Desolation        #",
    "# Relic: Sunken Amulet | Curse: Echoing Whispers   #",
    "# Tactical choice: Use iron shield to block beast  #",
    "##################################################"
  ].join('\n');
}

export function buildDossier(outputDir: string): Dossier {
  const gameDir = path.join(outputDir, 'game');
  const screenDir = path.join(outputDir, 'screenshots');
  
  if (!fs.existsSync(gameDir)) fs.mkdirSync(gameDir, { recursive: true });
  if (!fs.existsSync(screenDir)) fs.mkdirSync(screenDir, { recursive: true });

  const htmlContent = '<!DOCTYPE html><html><head><title>Ascii Roguelike</title></head><body><pre>' + generateAsciiArt() + '</pre></body></html>';
  fs.writeFileSync(path.join(gameDir, 'index.html'), htmlContent);
  
  const svgContent = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="100%" height="100%" fill="black"/><text x="20" y="40" fill="white" font-family="monospace">@ adventurer</text></svg>';
  fs.writeFileSync(path.join(screenDir, 'encounter.svg'), svgContent);

  const files: FileEntry[] = [
    {
      path: 'game/index.html',
      size: Buffer.byteLength(htmlContent, 'utf-8'),
      declarations: ['index.html', 'generateAsciiArt']
    }
  ];

  const hash = crypto.createHash('sha256').update(htmlContent).digest('hex');
  
  const dossier: Dossier = {
    gameId: 'u-quiet-falcon-97-8854',
    timestamp: new Date().toISOString(),
    files,
    hash
  };

  fs.writeFileSync(path.join(outputDir, 'dossier.json'), JSON.stringify(dossier, null, 2));
  return dossier;
}

export async function main(): Promise<void> {
  const outputDir = path.resolve(process.cwd(), 'output');
  console.log('Memulai pembuatan artefak game di:', outputDir);
  const dossier = buildDossier(outputDir);
  console.log('Dossier berhasil dibuat dengan hash:', dossier.hash);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(err => {
    console.error('Error fatal:', err);
    process.exit(1);
  });
}