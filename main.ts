import * as fs from 'node:fs';
import * as path from 'node:path';

export interface PredictionOutput {
    text: string;
    characterCount: number;
    isValid: boolean;
}

export function generatePrediction(): string {
    const predictionLine = "BTC USD 98500: Institutional supply absorption outpaces miner distribution ahead of macro liquidity expansion.";
    return predictionLine;
}

export function validateEntry(text: string): boolean {
    if (!text || typeof text !== 'string') return false;
    const trimmed = text.trim();
    if (trimmed.length === 0 || trimmed.length > 160) return false;
    return true;
}

export async function main(): void {
    const outputDir = path.resolve('/output');
    const outputPath = path.join(outputDir, 'entry.txt');

    const text = generatePrediction();

    if (!validateEntry(text)) {
        throw new Error('Entry fails validation constraints: must be 1-160 non-whitespace characters.');
    }

    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    fs.writeFileSync(outputPath, text, 'utf-8');
    console.log(`[make.fun] Entry successfully written to ${outputPath}`);
    console.log(`[make.fun] Content: "${text}" (${text.length} chars)`);
}

if (require.main === module) {
    main().catch((err) => {
        console.error('[make.fun Error]', err);
        process.exit(1);
    });
}
