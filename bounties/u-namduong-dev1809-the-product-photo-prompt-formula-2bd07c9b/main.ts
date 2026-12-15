import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_ENTRY_CHARS = 780;
export const DEFAULT_OUTPUT_PATH = "/output/entry.txt";

export interface PromptSlotValues {
  product: string;
  materialFinish: string;
  color: string;
  surface: string;
  backgroundTone: string;
  keyDetail: string;
}

export interface EntryArtifact {
  text: string;
  charCount: number;
  utf8Bytes: number;
  sha256: string;
  outputPath: string;
}

export function buildPromptFormula(): string {
  return [
    "FORMULA:",
    "Studio e-commerce photo of [PRODUCT] ([MATERIAL_FINISH], [COLOR]) resting on [SURFACE] against a clean [BG_TONE] backdrop.",
    "Lit by soft diffused key light at 45°, subtle rim highlight, and gentle contact shadow.",
    "Shot at 85mm f/8, eye-level 3/4 angle, razor-sharp [KEY_DETAIL], true-to-life color, zero clutter, 8k commercial packshot."
  ].join(" ");
}

export function fillPromptFormula(slots: PromptSlotValues): string {
  const sanitized: PromptSlotValues = {
    product: slots.product.trim(),
    materialFinish: slots.materialFinish.trim(),
    color: slots.color.trim(),
    surface: slots.surface.trim(),
    backgroundTone: slots.backgroundTone.trim(),
    keyDetail: slots.keyDetail.trim()
  };

  for (const [key, value] of Object.entries(sanitized)) {
    if (value.length === 0) {
      throw new Error(`Slot '${key}' must not be empty.`);
    }
  }

  return [
    "EXAMPLE:",
    `Studio e-commerce photo of ${sanitized.product} (${sanitized.materialFinish}, ${sanitized.color}) resting on ${sanitized.surface} against a clean ${sanitized.backgroundTone} backdrop.`,
    "Lit by soft diffused key light at 45°, subtle rim highlight, and gentle contact shadow.",
    `Shot at 85mm f/8, eye-level 3/4 angle, razor-sharp ${sanitized.keyDetail}, true-to-life color, zero clutter, 8k commercial packshot.`
  ].join(" ");
}

export function composeEntryText(slots?: PromptSlotValues): string {
  const defaultSlots: PromptSlotValues = slots ?? {
    product: "a matte ceramic pour-over coffee dripper",
    materialFinish: "ribbed stoneware",
    color: "warm cream",
    surface: "honed travertine stone",
    backgroundTone: "soft-gray",
    keyDetail: "glaze texture"
  };

  const formula = buildPromptFormula();
  const example = fillPromptFormula(defaultSlots);
  return `${formula}\n\n${example}`.replace(/\r\n/g, "\n").trim();
}

export function validateEntryGate(text: string): { charCount: number; utf8Bytes: number } {
  if (text.trim().length === 0) {
    throw new Error("Gate failure: entry text cannot be empty or whitespace-only.");
  }

  const charCount = [...text].length;
  if (charCount < 1 || charCount > MAX_ENTRY_CHARS) {
    throw new Error(`Gate failure: character count ${charCount} exceeds allowed range 1..${MAX_ENTRY_CHARS}.`);
  }

  const utf8Bytes = Buffer.byteLength(text, "utf8");
  return { charCount, utf8Bytes };
}

export async function writeEntryFile(text: string, targetPath = DEFAULT_OUTPUT_PATH): Promise<EntryArtifact> {
  const { charCount, utf8Bytes } = validateEntryGate(text);
  const resolvedPath = path.resolve(targetPath);
  await mkdir(path.dirname(resolvedPath), { recursive: true });
  await writeFile(resolvedPath, text, { encoding: "utf8" });

  const sha256 = createHash("sha256").update(text, "utf8").digest("hex");
  return {
    text,
    charCount,
    utf8Bytes,
    sha256,
    outputPath: resolvedPath
  };
}

export async function main(): Promise<EntryArtifact> {
  const targetPath = process.env.ENTRY_OUTPUT_PATH || DEFAULT_OUTPUT_PATH;
  const entryText = composeEntryText();
  const artifact = await writeEntryFile(entryText, targetPath);
  console.log(
    JSON.stringify({
      status: "ok",
      outputPath: artifact.outputPath,
      charCount: artifact.charCount,
      utf8Bytes: artifact.utf8Bytes,
      sha256: artifact.sha256
    })
  );
  return artifact;
}

const entryHref = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entryHref) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exitCode = 1;
  });
}
