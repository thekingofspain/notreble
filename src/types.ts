export interface Config {
  /** Whether the transform is enabled. Default: true */
  enabled: boolean
  /** Glob patterns to exclude from transform. Default: [] */
  exclude: string[]
  /** CSS output mode. Default: "modules" */
  cssMode: 'modules' | 'apply-only'
  /** Whether to keep original className as a comment. Default: false */
  keepOriginalAsComment: boolean
}

export const DEFAULT_CONFIG: Config = {
  enabled: true,
  exclude: [],
  cssMode: 'modules',
  keepOriginalAsComment: false,
}

export interface TransformResult {
  tsx: string
  css: string
}

export interface WrittenFile {
  /** Absolute path to the file */
  path: string
  /** File mtime before shadcn ran (undefined = new file) */
  mtimeBefore: number | undefined
}

export interface HookContext {
  /** cwd where the CLI was invoked */
  cwd: string
  /** The shadcn sub-command that was run e.g. "add", "init" */
  command: string
  /** Raw args passed to shadcn */
  args: string[]
  /** Files written or modified by shadcn */
  written: WrittenFile[]
  /** Resolved user config */
  config: Config
}
