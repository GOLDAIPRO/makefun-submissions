import * as fs from 'node:fs';
import * as path from 'node:path';

export interface PromptResult {
  success: boolean;
  length: number;
  outputPath: string;
  content: string;
}

export function generateProductPrompt(): string {
  const template = `Professional e-commerce product photograph of [PRODUCT], set against a minimalist [BACKGROUND_COLOR] studio backdrop with soft diffused side-lighting casting gentle natural shadows, captured on a high-end macro lens at f/2.8, hyper-realistic texture detail, commercial catalog grade, pristine clarity, 8k resolution.`;
  const example = `Professional e-commerce product photograph of artisan handmade ceramic coffee mug with matte sage green glaze, set against a minimalist warm beige studio backdrop with soft diffused side-lighting casting gentle natural shadows, captured on a high-end macro lens at f/2.8, hyper-realistic texture detail, commercial catalog grade, pristine clarity, 8k resolution.`;
  
  const combined = `FORMULA:\n${template}\n\nEXAMPLE:\n${example}`;
  return combined;
}

export async function main(): Promise<void> {
  const outputDir = path.resolve('/output');
  const outputFile = path.join(outputDir, 'entry.txt');

  try {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const promptText = generateProductPrompt();
    
    if (promptText.length === 0 || promptText.length > 780) {
      throw new Error(`Prompt length ${promptText.length} violates the 1-780 character limit.`);
    }

    if (promptText.trim().length === 0) {
      throw new Error('Prompt cannot consist solely of whitespace.');
    }

    fs.writeFileSync(outputFile, promptText, 'utf-8');
    console.log(`[SUCCESS] Product photo prompt successfully written to ${outputFile}`);
    console.log(`[INFO] Character count: ${promptText.length}`);
  } catch (error) {
    console.error('[ERROR] Failed to write entry:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}