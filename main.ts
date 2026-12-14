import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

interface Point {
  x: number;
  y: number;
  dist: number;
  path: string;
}

export function solveMaze(grid: string[]): { path: string; distance: number; cpuTimeUs: number } {
  const startTime = performance.now();
  const rows = grid.length;
  const cols = grid[0].length;
  
  let start: { x: number; y: number } = { x: 0, y: 0 };
  let end: { x: number; y: number } = { x: cols - 1, y: rows - 1 };
  
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === 'S') start = { x: c, y: r };
      if (grid[r][c] === 'E') end = { x: c, y: r };
    }
  }

  const queue: Point[] = [{ x: start.x, y: start.y, dist: 0, path: '' }];
  const visited: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));
  visited[start.y][start.x] = true;

  const directions = [
    { dx: 0, dy: -1, dir: 'U' },
    { dx: 0, dy: 1, dir: 'D' },
    { dx: -1, dy: 0, dir: 'L' },
    { dx: 1, dy: 0, dir: 'R' }
  ];

  let shortestPath = '';
  let shortestDist = -1;

  while (queue.length > 0) {
    const current = queue.shift()!;
    
    if (current.x === end.x && current.y === end.y) {
      shortestPath = current.path;
      shortestDist = current.dist;
      break;
    }

    for (const { dx, dy, dir } of directions) {
      const nx = current.x + dx;
      const ny = current.y + dy;

      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !visited[ny][nx]) {
        if (grid[ny][nx] !== '#') {
          visited[ny][nx] = true;
          queue.push({ x: nx, y: ny, dist: current.dist + 1, path: current.path + dir });
        }
      }
    }
  }

  const endTime = performance.now();
  const cpuTimeUs = Math.round((endTime - startTime) * 1000);

  return {
    path: shortestPath,
    distance: shortestDist,
    cpuTimeUs,
  };
}

export function verifyDeterminism(grid: string[]): boolean {
  const run1 = JSON.stringify(solveMaze(grid));
  const run2 = JSON.stringify(solveMaze(grid));
  const hash1 = createHash('sha256').update(run1).digest('hex');
  const hash2 = createHash('sha256').update(run2).digest('hex');
  return hash1 === hash2;
}

export async function main(): Promise<void> {
  console.log('Memulai simulasi maze blitz solver...');
  const sampleMaze = [
    'S . . . .',
    '. # # # .',
    '. . . # E',
    '# # . . .',
    '# # # # #'
  ];

  const result = solveMaze(sampleMaze);
  console.log('Hasil Jalur:', result.path);
  console.log('Jarak:', result.distance);
  console.log('Waktu CPU (µs):', result.cpuTimeUs);

  const isDeterministic = verifyDeterminism(sampleMaze);
  console.log('Verifikasi Deterministik:', isDeterministic);
  if (!isDeterministic) {
    process.exit(1);
  }
  console.log('Semua pengujian berhasil dijalankan.');
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Terjadi kesalahan:', err);
    process.exit(1);
  });
}
