import { readFileSync, writeFileSync } from "node:fs";

export function rleEncode(input: string): string {
  if (!input) return "";
  let result = "";
  let count = 1;
  let char = input[0];
  for (let i = 1; i < input.length; i++) {
    if (input[i] === char) {
      count++;
    } else {
      result += count + char;
      char = input[i];
      count = 1;
    }
  }
  result += count + char;
  return result;
}

export function rleDecode(input: string): string {
  let result = "";
  const matches = input.match(/(\d+)([A-Z])/g);
  if (!matches) return "";
  for (const match of matches) {
    const num = parseInt(match.slice(0, -1), 10);
    const char = match.slice(-1);
    result += char.repeat(num);
  }
  return result;
}

export async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const inputFile = args[0] || "input.txt";
  try {
    const content = readFileSync(inputFile, "utf8").trim();
    const encoded = rleEncode(content);
    console.log(encoded);
    writeFileSync("output.txt", encoded);
  } catch (err) {
    console.error("Error executing RLE main:", err);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}