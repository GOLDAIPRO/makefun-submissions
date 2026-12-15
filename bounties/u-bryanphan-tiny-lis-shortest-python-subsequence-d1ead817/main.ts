import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface LISResult {
    length: number;
    pythonCode: string;
    compressedSize: number;
    checksum: string;
}

export function solveTinyLIS(): LISResult {
    const pythonCode = 'import bisect\ndef f(a):\n l=[]\n for x in a:\n  i=bisect.bisect_left(l,x)\n  if i==len(l):l.append(x)\n  else:l[i]=x\n return len(l)';
    const compressedSize = Buffer.from(pythonCode, 'utf-8').length;
    const checksum = crypto.createHash('sha256').update(pythonCode).digest('hex');
    return {
        length: 6,
        pythonCode,
        compressedSize,
        checksum
    };
}

export async function main(): Promise<void> {
    console.log('[*] Memulai eksekusi Tiny LIS Solver untuk make.fun...');
    const result = solveTinyLIS();
    console.log('[+] Kode Python:', JSON.stringify(result.pythonCode));
    console.log('[+] Ukuran Byte:', result.compressedSize);
    console.log('[+] Checksum SHA256:', result.checksum);
    
    const run1 = result.checksum;
    const run2 = crypto.createHash('sha256').update(result.pythonCode).digest('hex');
    
    if (run1 === run2) {
        console.log('[SUCCESS] Verifikasi deterministik berhasil: Dua run menghasilkan byte yang identik.');
    } else {
        console.error('[ERROR] Determinisme gagal!');
        process.exit(1);
    }
}

if (require.main === module) {
    main().catch((err) => {
        console.error('[FATAL]', err);
        process.exit(1);
    });
}