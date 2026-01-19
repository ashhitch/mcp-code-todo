import * as fs from 'fs/promises';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  generateId,
  getContextLines,
  isBinaryFile,
  matchesIncludePattern,
  readFileContent,
  shouldExclude,
  validateDirectory,
  walkDirectory,
} from '../utils.js';

const TEST_DIR = path.join(process.cwd(), 'test-fixtures');

describe('utils', () => {
  describe('isBinaryFile', () => {
    it('should return true for binary extensions', () => {
      expect(isBinaryFile('image.png')).toBe(true);
      expect(isBinaryFile('file.exe')).toBe(true);
      expect(isBinaryFile('archive.zip')).toBe(true);
      expect(isBinaryFile('font.woff2')).toBe(true);
    });

    it('should return false for text file extensions', () => {
      expect(isBinaryFile('script.ts')).toBe(false);
      expect(isBinaryFile('readme.md')).toBe(false);
      expect(isBinaryFile('config.json')).toBe(false);
    });
  });

  describe('shouldExclude', () => {
    it('should exclude node_modules by default', () => {
      expect(shouldExclude('node_modules/package/file.js', [])).toBe(true);
      expect(shouldExclude('src/node_modules/file.js', [])).toBe(true);
    });

    it('should exclude .git directory', () => {
      expect(shouldExclude('.git/config', [])).toBe(true);
    });

    it('should not exclude regular paths', () => {
      expect(shouldExclude('src/index.ts', [])).toBe(false);
      expect(shouldExclude('lib/utils.js', [])).toBe(false);
    });

    it('should exclude custom patterns', () => {
      expect(shouldExclude('custom/path/file.ts', ['custom'])).toBe(true);
    });
  });

  describe('matchesIncludePattern', () => {
    it('should match all files when no patterns specified', () => {
      expect(matchesIncludePattern('any/file.ts', [])).toBe(true);
    });

    it('should match files with *.ext pattern', () => {
      expect(matchesIncludePattern('file.ts', ['*.ts'])).toBe(true);
      expect(matchesIncludePattern('file.js', ['*.ts'])).toBe(false);
    });

    it('should match files with **/*.ext pattern', () => {
      expect(matchesIncludePattern('src/file.ts', ['**/*.ts'])).toBe(true);
      expect(matchesIncludePattern('file.js', ['**/*.ts'])).toBe(false);
    });
  });

  describe('validateDirectory', () => {
    beforeEach(async () => {
      await fs.mkdir(TEST_DIR, { recursive: true });
    });

    afterEach(async () => {
      await fs.rm(TEST_DIR, { recursive: true, force: true });
    });

    it('should return valid for existing directory', async () => {
      const result = await validateDirectory(TEST_DIR);
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should return invalid for non-existent directory', async () => {
      const result = await validateDirectory('/non/existent/path');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('does not exist');
    });

    it('should return invalid for file path', async () => {
      const filePath = path.join(TEST_DIR, 'test.txt');
      await fs.writeFile(filePath, 'test');

      const result = await validateDirectory(filePath);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('not a directory');
    });
  });

  describe('walkDirectory', () => {
    beforeEach(async () => {
      await fs.mkdir(TEST_DIR, { recursive: true });
      await fs.mkdir(path.join(TEST_DIR, 'src'), { recursive: true });
      await fs.mkdir(path.join(TEST_DIR, 'node_modules'), { recursive: true });

      await fs.writeFile(path.join(TEST_DIR, 'index.ts'), '// TODO: test');
      await fs.writeFile(path.join(TEST_DIR, 'src', 'utils.ts'), '// code');
      await fs.writeFile(
        path.join(TEST_DIR, 'node_modules', 'pkg.js'),
        '// pkg',
      );
    });

    afterEach(async () => {
      await fs.rm(TEST_DIR, { recursive: true, force: true });
    });

    it('should find files in directory', async () => {
      const files = await walkDirectory(TEST_DIR, [], []);
      expect(files.length).toBeGreaterThan(0);
      expect(files.some((f) => f.endsWith('index.ts'))).toBe(true);
    });

    it('should exclude node_modules by default', async () => {
      const files = await walkDirectory(TEST_DIR, [], []);
      expect(files.some((f) => f.includes('node_modules'))).toBe(false);
    });

    it('should filter by include patterns', async () => {
      const files = await walkDirectory(TEST_DIR, ['*.ts'], []);
      expect(files.every((f) => f.endsWith('.ts'))).toBe(true);
    });
  });

  describe('generateId', () => {
    it('should generate consistent IDs', () => {
      const id1 = generateId('/path/to/file.ts', 10);
      const id2 = generateId('/path/to/file.ts', 10);
      expect(id1).toBe(id2);
    });

    it('should generate different IDs for different inputs', () => {
      const id1 = generateId('/path/to/file.ts', 10);
      const id2 = generateId('/path/to/file.ts', 11);
      expect(id1).not.toBe(id2);
    });

    it('should generate IDs of expected length', () => {
      const id = generateId('/path/to/file.ts', 10);
      expect(id.length).toBe(24);
    });
  });

  describe('getContextLines', () => {
    const lines = [
      'line 1',
      'line 2',
      'line 3',
      'line 4',
      'line 5',
      'line 6',
      'line 7',
    ];

    it('should return context around target line', () => {
      const result = getContextLines(lines, 4, 2);
      expect(result).toContain('line 2');
      expect(result).toContain('line 4');
      expect(result).toContain('line 6');
    });

    it('should mark the target line', () => {
      const result = getContextLines(lines, 4, 2);
      expect(result).toContain('>');
    });

    it('should handle edge cases at start', () => {
      const result = getContextLines(lines, 1, 2);
      expect(result).toContain('line 1');
      expect(result).toContain('line 2');
    });

    it('should handle edge cases at end', () => {
      const result = getContextLines(lines, 7, 2);
      expect(result).toContain('line 6');
      expect(result).toContain('line 7');
    });
  });

  describe('readFileContent', () => {
    beforeEach(async () => {
      await fs.mkdir(TEST_DIR, { recursive: true });
    });

    afterEach(async () => {
      await fs.rm(TEST_DIR, { recursive: true, force: true });
    });

    it('should read file content', async () => {
      const filePath = path.join(TEST_DIR, 'test.txt');
      await fs.writeFile(filePath, 'hello world');

      const content = await readFileContent(filePath);
      expect(content).toBe('hello world');
    });

    it('should return null for non-existent file', async () => {
      const content = await readFileContent('/non/existent/file.txt');
      expect(content).toBeNull();
    });
  });
});
