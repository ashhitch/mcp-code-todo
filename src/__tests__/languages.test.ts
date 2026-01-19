import { describe, expect, it } from 'vitest';
import {
  extensionToLanguage,
  getCommentSyntax,
  getLanguageFromPath,
  languageRegistry,
} from '../languages.js';

describe('languages', () => {
  describe('getLanguageFromPath', () => {
    it('should detect TypeScript files', () => {
      expect(getLanguageFromPath('file.ts')).toBe('typescript');
      expect(getLanguageFromPath('file.tsx')).toBe('tsx');
      expect(getLanguageFromPath('file.mts')).toBe('typescript');
    });

    it('should detect JavaScript files', () => {
      expect(getLanguageFromPath('file.js')).toBe('javascript');
      expect(getLanguageFromPath('file.jsx')).toBe('jsx');
      expect(getLanguageFromPath('file.mjs')).toBe('javascript');
    });

    it('should detect Python files', () => {
      expect(getLanguageFromPath('script.py')).toBe('python');
      expect(getLanguageFromPath('script.pyw')).toBe('python');
    });

    it('should detect special filenames', () => {
      expect(getLanguageFromPath('Makefile')).toBe('makefile');
      expect(getLanguageFromPath('Dockerfile')).toBe('dockerfile');
      expect(getLanguageFromPath('.bashrc')).toBe('bash');
    });

    it('should return null for unknown extensions', () => {
      expect(getLanguageFromPath('file.xyz')).toBeNull();
      expect(getLanguageFromPath('file.unknown')).toBeNull();
    });

    it('should handle paths with directories', () => {
      expect(getLanguageFromPath('/path/to/file.ts')).toBe('typescript');
      expect(getLanguageFromPath('src/components/Button.tsx')).toBe('tsx');
    });

    it('should be case insensitive for extensions', () => {
      expect(getLanguageFromPath('file.TS')).toBe('typescript');
      expect(getLanguageFromPath('file.PY')).toBe('python');
    });
  });

  describe('getCommentSyntax', () => {
    it('should return correct syntax for JavaScript/TypeScript', () => {
      const syntax = getCommentSyntax('typescript');
      expect(syntax?.lineComment).toBe('//');
      expect(syntax?.blockStart).toBe('/*');
      expect(syntax?.blockEnd).toBe('*/');
    });

    it('should return correct syntax for Python', () => {
      const syntax = getCommentSyntax('python');
      expect(syntax?.lineComment).toBe('#');
      expect(syntax?.blockStart).toBe('"""');
    });

    it('should return correct syntax for HTML', () => {
      const syntax = getCommentSyntax('html');
      expect(syntax?.blockStart).toBe('<!--');
      expect(syntax?.blockEnd).toBe('-->');
      expect(syntax?.lineComment).toBeUndefined();
    });

    it('should return correct syntax for SQL', () => {
      const syntax = getCommentSyntax('sql');
      expect(syntax?.lineComment).toBe('--');
    });

    it('should return null for unknown language', () => {
      expect(getCommentSyntax('unknown')).toBeNull();
    });
  });

  describe('languageRegistry', () => {
    it('should have all expected languages', () => {
      const expectedLanguages = [
        'javascript',
        'typescript',
        'python',
        'go',
        'rust',
        'java',
        'kotlin',
        'c',
        'cpp',
        'csharp',
        'swift',
        'php',
      ];

      for (const lang of expectedLanguages) {
        expect(languageRegistry[lang]).toBeDefined();
      }
    });
  });

  describe('extensionToLanguage', () => {
    it('should map common extensions', () => {
      expect(extensionToLanguage['.ts']).toBe('typescript');
      expect(extensionToLanguage['.py']).toBe('python');
      expect(extensionToLanguage['.go']).toBe('go');
      expect(extensionToLanguage['.rs']).toBe('rust');
    });
  });
});
