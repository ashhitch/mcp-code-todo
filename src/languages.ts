import * as path from 'path';

export interface CommentSyntax {
  lineComment?: string;
  blockStart?: string;
  blockEnd?: string;
}

export const languageRegistry: Record<string, CommentSyntax> = {
  javascript: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  typescript: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  jsx: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  tsx: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  python: { lineComment: '#', blockStart: '"""', blockEnd: '"""' },
  ruby: { lineComment: '#', blockStart: '=begin', blockEnd: '=end' },
  go: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  rust: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  java: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  kotlin: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  yaml: { lineComment: '#' },
  yml: { lineComment: '#' },
  shell: { lineComment: '#' },
  bash: { lineComment: '#' },
  sh: { lineComment: '#' },
  zsh: { lineComment: '#' },
  c: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  cpp: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  csharp: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  swift: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  php: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  html: { blockStart: '<!--', blockEnd: '-->' },
  css: { blockStart: '/*', blockEnd: '*/' },
  scss: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  less: { lineComment: '//', blockStart: '/*', blockEnd: '*/' },
  sql: { lineComment: '--', blockStart: '/*', blockEnd: '*/' },
  lua: { lineComment: '--', blockStart: '--[[', blockEnd: ']]' },
  perl: { lineComment: '#' },
  r: { lineComment: '#' },
  makefile: { lineComment: '#' },
  dockerfile: { lineComment: '#' },
  toml: { lineComment: '#' },
  ini: { lineComment: ';' },
  vim: { lineComment: '"' },
};

export const extensionToLanguage: Record<string, string> = {
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.ts': 'typescript',
  '.mts': 'typescript',
  '.cts': 'typescript',
  '.jsx': 'jsx',
  '.tsx': 'tsx',
  '.py': 'python',
  '.pyw': 'python',
  '.rb': 'ruby',
  '.go': 'go',
  '.rs': 'rust',
  '.java': 'java',
  '.kt': 'kotlin',
  '.kts': 'kotlin',
  '.yaml': 'yaml',
  '.yml': 'yml',
  '.sh': 'shell',
  '.bash': 'bash',
  '.zsh': 'zsh',
  '.c': 'c',
  '.h': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.cs': 'csharp',
  '.swift': 'swift',
  '.php': 'php',
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.scss': 'scss',
  '.less': 'less',
  '.sql': 'sql',
  '.lua': 'lua',
  '.pl': 'perl',
  '.pm': 'perl',
  '.r': 'r',
  '.R': 'r',
  '.toml': 'toml',
  '.ini': 'ini',
  '.vim': 'vim',
  '.vimrc': 'vim',
};

export const filenameToLanguage: Record<string, string> = {
  'Makefile': 'makefile',
  'makefile': 'makefile',
  'GNUmakefile': 'makefile',
  'Dockerfile': 'dockerfile',
  '.bashrc': 'bash',
  '.bash_profile': 'bash',
  '.zshrc': 'zsh',
  '.zsh_profile': 'zsh',
};

export function getLanguageFromPath(filePath: string): string | null {
  const basename = path.basename(filePath);
  
  if (filenameToLanguage[basename]) {
    return filenameToLanguage[basename];
  }
  
  const ext = path.extname(filePath).toLowerCase();
  return extensionToLanguage[ext] || null;
}

export function getCommentSyntax(language: string): CommentSyntax | null {
  return languageRegistry[language] || null;
}
