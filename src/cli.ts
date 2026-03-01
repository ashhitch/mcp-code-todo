export interface CliArgs {
  workspaceRoot?: string;
}

export function parseCliArgs(args: string[]): CliArgs {
  const result: CliArgs = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--workspace-root' && i + 1 < args.length) {
      result.workspaceRoot = args[i + 1];
      i++; // Skip next arg since it is consumed as value
      continue;
    }

    if (arg.startsWith('--workspace-root=')) {
      const value = arg.slice('--workspace-root='.length);
      if (value.length > 0) {
        result.workspaceRoot = value;
      }
    }
  }

  return result;
}
