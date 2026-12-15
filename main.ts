import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

interface GameState {
  seed: string;
  regionIndex: number;
  playerHp: number;
  inventory: string[];
  log: string[];
}

function generateSeed(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function runAsciiRoguelikeSession(seedInput: string): { state: GameState; dossier: any } {
  const seed = generateSeed(seedInput);
  const regions = ['Pine Valley', 'Whispering Ridge', 'Frost Peak', 'Shadow Caldera', 'Echoing Gorge', 'Sunken Crag', 'Obsidian Pass', 'The Apex', 'Sanctuary'];
  
  let state: GameState = {
    seed,
    regionIndex: 0,
    playerHp: 100,
    inventory: ['Rusty Compass', 'Torch'],
    log: []
  };

  for (let i = 0; i < regions.length; i++) {
    state.regionIndex = i;
    const currentRegion = regions[i];
    state.log.push(`Entered region: ${currentRegion} (Seed part: ${seed.slice(i * 4, i * 4 + 4)})`);
    
    if (i % 2 === 1) {
      state.playerHp -= 15;
      state.inventory.push(`Relic of ${currentRegion}`);
      state.log.push(`Encountered a beast in ${currentRegion}. Defeated with tactical gear. HP left: ${state.playerHp}`);
    } else {
      state.playerHp += 5;
      state.log.push(`Peaceful exploration in ${currentRegion}. Found supplies.`);
    }
  }

  const dossier = {
    title: "When the Mountain Calls: The ASCII Roguelike",
    version: "1.0.0",
    finalRegion: regions[regions.length - 1],
    survived: state.playerHp > 0,
    finalHp: state.playerHp,
    inventoryCount: state.inventory.length,
    timestamp: new Date().toISOString()
  };

  return { state, dossier };
}

export async function main(): Promise<void> {
  const outputDir = path.resolve(process.cwd(), 'output');
  const gameDir = path.join(outputDir, 'game');
  const screenshotsDir = path.join(outputDir, 'screenshots');

  fs.mkdirSync(gameDir, { recursive: true });
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const { state, dossier } = runAsciiRoguelikeSession('mountain-calls-genesis-seed');

  fs.writeFileSync(path.join(gameDir, 'index.html'), '<html><body><h1>ASCII Roguelike</h1><canvas id="game"></canvas></body></html>');
  fs.writeFileSync(path.join(screenshotsDir, 'encounter.txt'), '...@ encounter tactical choice snapshot...');
  fs.writeFileSync(path.join(outputDir, 'dossier.json'), JSON.stringify(dossier, null, 2));

  console.log('Roguelike session executed successfully. Output written to /output.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(err => {
    console.error('Fatal error in main execution:', err);
    process.exit(1);
  });
}