import * as fs from 'node:fs';
import * as path from 'node:path';

export interface EntryConfig {
    outputPath: string;
    maxWords: number;
    maxLength: number;
}

export function generateBatteryVerdict(): string {
    const text = 'At 3 percent, I judge every tab open on your browser and every bad life choice that led us here.';
    const words = text.trim().split(/\s+/);
    if (words.length > 25) {
        throw new Error('Entry exceeds 25 words limit.');
    }
    return text;
}

export function validateEntry(text: string): boolean {
    if (!text || text.trim().length === 0) {
        return false;
    }
    if (text.length > 200) {
        return false;
    }
    return true;
}

export async function main(): Promise<void> {
    console.log('Memulai proses pembuatan entry baterai ponsel...');
    const verdict = generateBatteryVerdict();
    
    if (!validateEntry(verdict)) {
        throw new Error('Entry gagal melewati validasi panjang karakter.');
    }

    const outputDir = path.resolve('/output');
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    const filePath = path.join(outputDir, 'entry.txt');
    fs.writeFileSync(filePath, verdict, 'utf-8');
    console.log('Entry berhasil ditulis ke: ' + filePath);
    console.log('Isi entry: ' + verdict);
}

if (require.main === module) {
    main().catch((err) => {
        console.error('Kesalahan eksekusi:', err);
        process.exit(1);
    });
}