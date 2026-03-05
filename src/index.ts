#!/usr/bin/env node

import {
  McpServer,
  type RegisteredResource,
  type RegisteredResourceTemplate,
  type RegisteredTool,
  ResourceTemplate,
} from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { parseCliArgs } from './cli.js';
import {
  clearCache,
  getCachedResult,
  getTodoContext,
  getTodosForFile,
  groupTodosByTopic,
  scanTodos,
} from './scanner.js';
import type { ScanOptions } from './types.js';
import { validateDirectory } from './utils.js';

const server = new McpServer({
  name: 'code-todo',
  version: '1.2.0',
  description:
    'MCP server for scanning and exposing TODO comments in codebases',
});

let configuredRoot: string | null = null;

async function initializeWorkspaceFromArgs(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.workspaceRoot) {
    const validation = await validateDirectory(args.workspaceRoot);
    if (validation.valid) {
      configuredRoot = args.workspaceRoot;
    } else {
      console.error(`Warning: Invalid --workspace-root: ${validation.error}`);
    }
  }
}

function getWorkspaceRoot(): string | null {
  // Priority order for workspace detection:
  // 1. Explicitly configured root via set_workspace tool
  if (configuredRoot) {
    return configuredRoot;
  }

  // 2. VS Code workspace folder (set by VS Code when launching MCP servers)
  if (process.env.VSCODE_CWD) {
    return process.env.VSCODE_CWD;
  }

  // 3. Common IDE environment variables
  if (process.env.WORKSPACE_FOLDER) {
    return process.env.WORKSPACE_FOLDER;
  }

  if (process.env.PROJECT_ROOT) {
    return process.env.PROJECT_ROOT;
  }

  // 4. Current working directory as fallback
  const cwd = process.cwd();
  const home = process.env.HOME;

  // Normalize paths for comparison (remove trailing slashes)
  const normalizedCwd = cwd.replace(/\/+$/, '');
  const normalizedHome = home?.replace(/\/+$/, '');

  // Reject root directory
  if (normalizedCwd === '' || normalizedCwd === '/') {
    return null;
  }

  // Reject home directory (only if HOME is defined)
  if (normalizedHome && normalizedCwd === normalizedHome) {
    return null;
  }

  // Reject paths that are direct children of root (e.g., /Users, /home, /var)
  // These are unlikely to be project directories
  const pathParts = normalizedCwd.split('/').filter(Boolean);
  if (pathParts.length <= 1) {
    return null;
  }

  return cwd;
}

const setWorkspaceTool = server.registerTool(
  'set_workspace',
  {
    description:
      "Set the workspace root directory for scanning TODOs. Call this first if the default workspace detection doesn't work.",
    inputSchema: {
      root: z
        .string()
        .describe('Absolute path to the workspace root directory'),
    },
  },
  async ({ root }) => {
    const validation = await validateDirectory(root);
    if (!validation.valid) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: validation.error }),
          },
        ],
        isError: true,
      };
    }

    configuredRoot = root;
    clearCache();

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ success: true, workspace: root }),
        },
      ],
    };
  },
);

const getWorkspaceTool = server.registerTool(
  'get_workspace',
  {
    description:
      'Get the current workspace root directory that will be used for scanning.',
  },
  async () => {
    const root = getWorkspaceRoot();
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            workspace: root,
            source: configuredRoot ? 'configured' : root ? 'detected' : 'none',
            hint: root
              ? undefined
              : 'Use set_workspace tool to configure the workspace root',
          }),
        },
      ],
    };
  },
);

const todoListResource: RegisteredResource = server.registerResource(
  'todo-list',
  'todo://list',
  {},
  async (uri) => {
    const root = getWorkspaceRoot();
    if (!root) {
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({
              error:
                'No workspace configured. Use set_workspace tool to set the root directory.',
            }),
          },
        ],
      };
    }

    let result = getCachedResult();
    if (!result) {
      try {
        result = await scanTodos({ root });
      } catch (error) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify({ error: String(error) }),
            },
          ],
        };
      }
    }

    return {
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  },
);

const todoFileResourceTemplate = new ResourceTemplate('todo://file/{path}', {
  list: undefined,
});

const todoFileResource: RegisteredResourceTemplate = server.registerResource(
  'todo-file',
  todoFileResourceTemplate,
  {},
  async (uri, variables) => {
    const pathVar = Array.isArray(variables.path)
      ? variables.path[0]
      : variables.path;
    const filePath = decodeURIComponent(pathVar);

    const root = getWorkspaceRoot();
    if (!root) {
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({
              error:
                'No workspace configured. Use set_workspace tool to set the root directory.',
            }),
          },
        ],
      };
    }

    let result = getCachedResult();
    if (!result) {
      try {
        result = await scanTodos({ root });
      } catch (error) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify({ error: String(error) }),
            },
          ],
        };
      }
    }

    const todos = getTodosForFile(filePath);

    return {
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify({ todos, filePath }, null, 2),
        },
      ],
    };
  },
);

const scanTodosTool: RegisteredTool = server.registerTool(
  'scan_todos',
  {
    description:
      'Scan the codebase for TODO comments. Returns all found TODOs with their locations and metadata.',
    inputSchema: {
      root: z
        .string()
        .optional()
        .describe('Root directory to scan (defaults to workspace root)'),
      include: z
        .array(z.string())
        .optional()
        .describe(
          "Glob patterns for files to include (e.g., ['*.ts', '*.js'])",
        ),
      exclude: z
        .array(z.string())
        .optional()
        .describe("Glob patterns for files to exclude (e.g., ['test/**'])"),
    },
  },
  async ({ root, include, exclude }) => {
    const effectiveRoot = root || getWorkspaceRoot();

    if (!effectiveRoot) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error:
                'No workspace root specified or detected. Please either:\n' +
                "1. Provide the 'root' parameter with the directory path, or\n" +
                "2. Use the 'set_workspace' tool to configure the workspace first.",
            }),
          },
        ],
        isError: true,
      };
    }

    const options: ScanOptions = {
      root: effectiveRoot,
      include: include || [],
      exclude: exclude || [],
    };

    clearCache();

    try {
      const result = await scanTodos(options);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: String(error) }),
          },
        ],
        isError: true,
      };
    }
  },
);

const explainTodoTool: RegisteredTool = server.registerTool(
  'explain_todo',
  {
    description:
      'Get more context for a specific TODO item, including surrounding code lines.',
    inputSchema: {
      id: z.string().describe('The unique ID of the TODO item'),
      contextLines: z
        .number()
        .optional()
        .default(5)
        .describe(
          'Number of context lines to include above and below (default: 5)',
        ),
    },
  },
  async ({ id, contextLines }) => {
    const result = getCachedResult();
    if (!result) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error: 'No TODOs scanned yet. Please run scan_todos first.',
            }),
          },
        ],
        isError: true,
      };
    }

    const context = getTodoContext(id, contextLines);
    if (!context) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: `TODO with id '${id}' not found.` }),
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(context, null, 2),
        },
      ],
    };
  },
);

const groupTodosByTopicTool: RegisteredTool = server.registerTool(
  'group_todos_by_topic',
  {
    description:
      'Group TODOs by various criteria including file paths, priority, and ownership.',
  },
  async () => {
    const result = getCachedResult();
    if (!result) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error: 'No TODOs scanned yet. Please run scan_todos first.',
            }),
          },
        ],
        isError: true,
      };
    }

    const groups = groupTodosByTopic();

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(groups, null, 2),
        },
      ],
    };
  },
);

const findTodosPrompt = server.registerPrompt(
  'find_todos_in_app',
  {
    title: 'Find TODOs In App',
    description:
      'Guide the client through discovering TODOs in the current app and investigating the most relevant ones.',
    argsSchema: {
      focus: z
        .string()
        .optional()
        .describe(
          'Optional area to focus on, such as auth, payments, frontend, or src/components',
        ),
      include: z
        .array(z.string())
        .optional()
        .describe('Optional include globs to narrow the scan'),
      exclude: z
        .array(z.string())
        .optional()
        .describe(
          'Optional exclude globs to skip generated or irrelevant paths',
        ),
    },
  },
  async ({ focus, include, exclude }) => {
    const scopeLines = [
      include?.length
        ? `- Use include globs: ${include.join(', ')}`
        : '- Use include globs only if the user wants to narrow the scan.',
      exclude?.length
        ? `- Use exclude globs: ${exclude.join(', ')}`
        : '- Exclude generated, vendor, or otherwise irrelevant paths when useful.',
      focus
        ? `- Prioritize TODOs related to: ${focus}`
        : '- Ask whether the user wants a specific area, feature, or folder prioritized.',
    ].join('\n');

    return {
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              'Help me find TODOs in my app using the code-todo MCP server.\n\n' +
              'Workflow:\n' +
              '- First, confirm the workspace with get_workspace. If none is configured, ask for or set it with set_workspace.\n' +
              '- Run scan_todos to collect TODOs across the codebase.\n' +
              `${scopeLines}\n` +
              '- Summarize the results by count, key files, owners, and priorities.\n' +
              '- Highlight the most important or risky TODOs first.\n' +
              '- If a TODO needs deeper inspection, call explain_todo for surrounding code context.\n' +
              '- If helpful, call group_todos_by_topic to cluster TODOs by file, priority, or ownership.\n' +
              '- End by recommending the next TODOs to tackle and why.',
          },
        },
      ],
    };
  },
);

async function main() {
  await initializeWorkspaceFromArgs();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('MCP TODO Scanner server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
