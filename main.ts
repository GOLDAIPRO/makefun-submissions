import * as fs from 'node:fs';
import * as path from 'node:path';

interface PredictionConfig {
  targetDate: string;
  predictedPrice: number;
  reason: string;
}

export function calculateNextFriday(): Date {
  const now = new Date();
  const resultDate = new Date(now);
  const day = now.getDay();
  const daysUntilFriday = (5 - day + 7) % 7;
  resultDate.setDate(now.getDate() + (daysUntilFriday === 0 ? 7 : daysUntilFriday));
  return resultDate;
}

export function generateEntryText(): string {
  const friday = calculateNextFriday();
  const dateStr = friday.toISOString().split('T')[0];
  const config: PredictionConfig = {
    targetDate: dateStr,
    predictedPrice: 98500,
    reason: 'Institutional ETF inflows and sustained macroeconomic liquidity expansion driving structural breakout.'
  };
  
  const line = `BTC ${config.targetDate}: $${config.predictedPrice} - ${config.reason}`;
  if (line.length > 160) {
    throw new Error('Entry exceeds 160 characters limit');
  }
  return line;
}

export async function main(): Promise<void> {
  try {
    const outputDir = path.resolve('/output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    const entryContent = generateEntryText();
    const outputPath = path.join(outputDir, 'entry.txt');
    
    fs.writeFileSync(outputPath, entryContent, 'utf8');
    console.log('Successfully wrote entry to:', outputPath);
    console.log('Content:', entryContent);
  } catch (error) {
    console.error('Error generating entry:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}