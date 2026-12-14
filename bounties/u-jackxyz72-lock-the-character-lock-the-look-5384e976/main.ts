import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

export interface VideoFormulaConfig {
  characterName: string;
  voiceProfile: string;
  visualPromptTemplate: string;
  audioPostProcess: string;
}

export function generateAIVideoFormula(config: VideoFormulaConfig): string {
  const formulaId = crypto.randomUUID().slice(0, 8);
  const text = [
    `FORMULA_ID: ${formulaId}`,
    `CHARACTER: ${config.characterName}`,
    `VOICE: ${config.voiceProfile}`,
    `VISUAL_LOCKED_LOOK: ${config.visualPromptTemplate}`,
    `AUDIO_CLEAN_FINISH: ${config.audioPostProcess}`,
    `CONSISTENCY_GATE: STABLE_FACE_AND_VOICE_v1.2`
  ].join('\n');
  return text;
}

export function validateEntryText(text: string): boolean {
  if (typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 1000) return false;
  return true;
}

export async function main(): Promise<void> {
  const outputDir = path.resolve('/output');
  const outputPath = path.join(outputDir, 'entry.txt');

  const config: VideoFormulaConfig = {
    characterName: 'Aria_Solana_Guardian',
    voiceProfile: 'Warm_Medium_Pitch_Clean_Denoised',
    visualPromptTemplate: 'Character signature cyan jacket, glowing neon amber eyes, stable keyframe geometry, fixed facial topology across all shots.',
    audioPostProcess: 'Highpass filter at 80Hz, adaptive noise reduction, LUFS target -14.'
  };

  const entryText = generateAIVideoFormula(config);

  if (!validateEntryText(entryText)) {
    throw new Error('Entry text gagal melewati validasi panjang atau format UTF-8.');
  }

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  fs.writeFileSync(outputPath, entryText, 'utf-8');
  console.log(`[SUKSES] Formula AI video berhasil ditulis ke ${outputPath}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[FATAL]', err);
    process.exit(1);
  });
}
