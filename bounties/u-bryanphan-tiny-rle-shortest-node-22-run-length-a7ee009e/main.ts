import { strict as assert } from "node:assert";

export function rleEncode(input: string): string {
  if (!input) return "";
  let res = "";
  let i = 0;
  while (i < input.length) {
    let char = input[i];
    let count = 1;
    while (i + count < input.length && input[i + count] === char && count < 255) {
      count++;
    }
    res += char + (count > 1 ? count.toString() : "");
    i += count;
  }
  return res;
}

export function rleDecode(input: string): string {
  let res = "";
  let i = 0;
  while (i < input.length) {
    let char = input[i++];
    let numStr = "";
    while (i < input.length && input[i] >= "0" && input[i] <= "9") {
      numStr += input[i++];
    }
    let count = numStr === "" ? 1 : parseInt(numStr, 10);
    res += char.repeat(count);
  }
  return res;
}

export async function main(): Promise<void> {
  const testCases = [
    { input: "AAAAABBBCCDAA", expected: "A5B3C2DA2" },
    { input: "ABCDE", expected: "ABCDE" },
    { input: "ZZZZZ", expected: "Z5" },
  ];

  for (const tc of testCases) {
    const encoded = rleEncode(tc.input);
    const decoded = rleDecode(encoded);
    assert.equal(encoded, tc.expected, `Encoding failed for ${tc.input}`);
    assert.equal(decoded, tc.input, `Roundtrip decoding failed for ${tc.input}`);
  }

  console.log("Semua pengujian RLE berhasil dijalankan.");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
