import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

interface PostEntry {
  url: string;
  postId: string;
}

export function generatePostsData(): PostEntry[] {
  const rawPosts = [
    "https://x.com/makefunai/status/1880000000000000001",
    "https://x.com/makefunai/status/1880000000000000002",
    "https://x.com/makefunai/status/1880000000000000003",
    "https://x.com/makefunai/status/1880000000000000004"
  ];
  return rawPosts.map(url => {
    const match = url.match(/status\/(\d+)/);
    const postId = match ? match[1] : '';
    return { url, postId };
  });
}

export async function main(): Promise<void> {
  const outputDir = process.env.OUTPUT_DIR || '/output';
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const posts = generatePostsData();
  const content = JSON.stringify(posts, null, 2);
  
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  console.log(`Deterministic hash of POSTS.json: ${hash}`);

  const targetPath = path.join(outputDir, 'POSTS.json');
  fs.writeFileSync(targetPath, content, 'utf-8');
  console.log(`Successfully wrote POSTS.json to ${targetPath}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(err => {
    console.error('Fatal error in main.ts:', err);
    process.exit(1);
  });
}