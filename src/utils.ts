import * as fs from 'fs/promises';
import * as path from 'path';

const MAX_FILE_SIZE = 1024 * 1024; // 1MB
const MAX_FILES = 10000; // Maximum files to scan
const MAX_DEPTH = 50; // Maximum directory depth

const DEFAULT_EXCLUDES = [
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  'coverage',
  '__pycache__',
  '.pytest_cache',
  'venv',
  '.venv',
  'env',
  '.env',
  'vendor',
  'target',
  'bin',
  'obj',
  '.idea',
  '.vscode',
  '.DS_Store',
];

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.bmp',
  '.ico',
  '.webp',
  '.svg',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.zip',
  '.tar',
  '.gz',
  '.rar',
  '.7z',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.mp3',
  '.mp4',
  '.avi',
  '.mov',
  '.wmv',
  '.flv',
  '.wav',
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
  '.eot',
  '.pyc',
  '.pyo',
  '.class',
  '.o',
  '.obj',
  '.sqlite',
  '.db',
  '.mdb',
  '.lock',
  '.lockb',
]);

export function isBinaryFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

export function shouldExclude(
  filePath: string,
  excludePatterns: string[],
): boolean {
  const allExcludes = [...DEFAULT_EXCLUDES, ...excludePatterns];
  const normalizedPath = filePath.replace(/\\/g, '/');

  for (const pattern of allExcludes) {
    if (
      normalizedPath.includes(`/${pattern}/`) ||
      normalizedPath.endsWith(`/${pattern}`) ||
      normalizedPath === pattern ||
      normalizedPath.startsWith(`${pattern}/`)
    ) {
      return true;
    }
  }
  return false;
}

export function matchesIncludePattern(
  filePath: string,
  includePatterns: string[],
): boolean {
  if (includePatterns.length === 0) return true;

  const normalizedPath = filePath.replace(/\\/g, '/');
  const basename = path.basename(filePath);
  const ext = path.extname(filePath);

  for (const pattern of includePatterns) {
    if (pattern.startsWith('*.')) {
      const patternExt = pattern.slice(1);
      if (ext === patternExt) return true;
    } else if (pattern.startsWith('**/*.')) {
      const patternExt = pattern.slice(4);
      if (ext === patternExt) return true;
    } else if (normalizedPath.includes(pattern) || basename === pattern) {
      return true;
    }
  }
  return false;
}

export async function readFileContent(
  filePath: string,
): Promise<string | null> {
  try {
    const stats = await fs.stat(filePath);

    if (stats.size > MAX_FILE_SIZE) {
      return null;
    }

    const content = await fs.readFile(filePath, 'utf-8');
    return content;
  } catch (error) {
    return null;
  }
}

export async function validateDirectory(
  dir: string,
): Promise<{ valid: boolean; error?: string }> {
  try {
    const stats = await fs.stat(dir);
    if (!stats.isDirectory()) {
      return { valid: false, error: `Path is not a directory: ${dir}` };
    }
    return { valid: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { valid: false, error: `Directory does not exist: ${dir}` };
    }
    if ((error as NodeJS.ErrnoException).code === 'EACCES') {
      return { valid: false, error: `Permission denied: ${dir}` };
    }
    return { valid: false, error: `Cannot access directory: ${dir}` };
  }
}

export async function walkDirectory(
  dir: string,
  includePatterns: string[],
  excludePatterns: string[],
): Promise<string[]> {
  const files: string[] = [];
  const visitedInodes = new Set<string>(); // Track visited directories to detect symlink loops

  async function walk(currentDir: string, depth: number): Promise<void> {
    // Prevent infinite recursion
    if (depth > MAX_DEPTH) {
      return;
    }

    // Stop if we've collected enough files
    if (files.length >= MAX_FILES) {
      return;
    }

    try {
      // Check for symlink loops
      const stats = await fs.stat(currentDir);
      const inodeKey = `${stats.dev}:${stats.ino}`;
      if (visitedInodes.has(inodeKey)) {
        return; // Already visited this directory (symlink loop)
      }
      visitedInodes.add(inodeKey);

      const entries = await fs.readdir(currentDir, { withFileTypes: true });

      for (const entry of entries) {
        if (files.length >= MAX_FILES) {
          return;
        }

        const fullPath = path.join(currentDir, entry.name);
        const relativePath = path.relative(dir, fullPath);

        if (shouldExclude(relativePath, excludePatterns)) {
          continue;
        }

        // Handle symlinks - check if they point to directories
        if (entry.isSymbolicLink()) {
          try {
            const linkStats = await fs.stat(fullPath);
            if (linkStats.isDirectory()) {
              await walk(fullPath, depth + 1);
            } else if (linkStats.isFile()) {
              if (
                !isBinaryFile(fullPath) &&
                matchesIncludePattern(relativePath, includePatterns)
              ) {
                files.push(fullPath);
              }
            }
          } catch {
            // Broken symlink - skip
          }
          continue;
        }

        if (entry.isDirectory()) {
          await walk(fullPath, depth + 1);
        } else if (entry.isFile()) {
          if (isBinaryFile(fullPath)) {
            continue;
          }

          if (matchesIncludePattern(relativePath, includePatterns)) {
            files.push(fullPath);
          }
        }
      }
    } catch (error) {
      // Permission denied or other errors - skip silently
    }
  }

  await walk(dir, 0);
  return files;
}

export function generateId(filePath: string, line: number): string {
  const hash = Buffer.from(`${filePath}:${line}`).toString('base64url');
  return hash.slice(-24); // Use last 24 chars to capture line number variation
}

export function getContextLines(
  lines: string[],
  targetLine: number,
  contextCount: number = 5,
): string {
  const start = Math.max(0, targetLine - contextCount - 1);
  const end = Math.min(lines.length, targetLine + contextCount);

  return lines
    .slice(start, end)
    .map((line, idx) => {
      const lineNum = start + idx + 1;
      const marker = lineNum === targetLine ? '>' : ' ';
      return `${marker} ${lineNum.toString().padStart(4)}: ${line}`;
    })
    .join('\n');
}
