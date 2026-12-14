import * as fs from 'node:fs';
import * as path from 'node:path';

interface RecipeConfig {
  name: string;
  topNotes: string[];
  heartNotes: string[];
  baseNotes: string[];
  carrier: string;
  instructions: string;
}

export function generateCocoCopycatRecipe(): string {
  const config: RecipeConfig = {
    name: "Coco Chic DIY Perfume Extract",
    topNotes: ["Sicilian Orange", "Calabrian Bergamot", "Grapefruit"],
    heartNotes: ["Pure Jasmine Extract", "May Rose", "Litchi Accord"],
    baseNotes: ["Indonesian Patchouli", "Haitian Vetiver", "Bourbon Vanilla", "White Musk"],
    carrier: "Jojoba Oil and 190-Proof Perfumer's Alcohol",
    instructions: "Mix 20ml carrier base with 10ml top notes, 15ml heart notes, and 15ml base notes in a dark glass bottle. Seal tightly and mature in a cool, dark place for 3 weeks, shaking gently every 3 days before first use."
  };

  const text = [
    `Recipe: ${config.name}`,
    ``,
    `Profile: A radiant, sophisticated amber-floral accord inspired by iconic elegance.`,
    ``,
    `Ingredients:`,
    `- Top: ${config.topNotes.join(', ')}`,
    `- Heart: ${config.heartNotes.join(', ')}`,
    `- Base: ${config.baseNotes.join(', ')}`,
    `- Base Diluent: ${config.carrier}`,
    ``,
    `Mixing & Maturation:`,
    config.instructions,
    ``,
    `Notes: Clean formulation optimized for clarity, precise ratios, and smooth longevity.`
  ].join('\n');

  return text;
}

export function validateEntry(text: string): boolean {
  const buffer = Buffer.from(text, 'utf-8');
  const charCount = text.length;
  return charCount >= 1 && charCount <= 800 && buffer.length > 0;
}

export async function main(): Promise<void> {
  const outputDir = path.resolve('/output');
  const outputPath = path.join(outputDir, 'entry.txt');

  try {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const recipeText = generateCocoCopycatRecipe();

    if (!validateEntry(recipeText)) {
      throw new Error('Generated entry failed validation constraints (1-800 chars UTF-8).');
    }

    fs.writeFileSync(outputPath, recipeText, 'utf-8');
    console.log(`Successfully generated and wrote entry to ${outputPath}`);
    console.log(`Character count: ${recipeText.length}`);
  } catch (error) {
    console.error('Error executing main process:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}