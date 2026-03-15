import { spawnSync } from 'node:child_process'

export interface RunResult {
  exitCode: number
}

/**
 * Flags on `add` that mean "preview only — no files written".
 * We must NOT fire the post-hook when these are present.
 */
const DRY_FLAGS = new Set(['--dry-run', '--diff', '--view'])

/**
 * Decide whether the post-hook should fire for a given invocation.
 *
 * Rules:
 *  - `add [components]`            → hook (always writes .tsx files)
 *  - `add --dry-run / --diff / --view` → NO hook (nothing written)
 *  - `init`                        → NO hook (only writes config/utils/css)
 *  - `init button combobox ...`    → hook (component names = extra positional args)
 *  - `migrate rtl|icons|radix`     → hook (rewrites existing .tsx files)
 *  - `migrate` (list only)         → NO hook
 *  - everything else               → NO hook (view, search, build, docs, info)
 */
export function shouldRunHook(args: string[]): boolean {
  if (args.length === 0) return false

  const command = args[0]

  // ── add ──────────────────────────────────────────────────────────────────
  if (command === 'add') {
    // Suppress if any preview flag is present
    return !args.some(a => DRY_FLAGS.has(a))
  }

  // ── init / create ─────────────────────────────────────────────────────────
  // Only hook when component names are passed as positional arguments.
  // Positional args are non-flag tokens after the command itself.
  if (command === 'init' || command === 'create') {
    const positional = args.slice(1).filter(a => !a.startsWith('-'))
    return positional.length > 0
  }

  // ── migrate ───────────────────────────────────────────────────────────────
  // Hook when a specific migration is named (rtl, icons, radix).
  // Plain `migrate` with no sub-command just lists available migrations.
  if (command === 'migrate') {
    const sub = args[1]
    return Boolean(sub && !sub.startsWith('-'))
  }

  return false
}

/**
 * Run the shadcn CLI with the given arguments, streaming stdout/stderr
 * directly to the terminal so the user sees the exact same output they
 * would from calling shadcn directly.
 *
 * Uses npx so the wrapper works regardless of whether shadcn is installed
 * locally or globally. If the user has shadcn in their project's
 * node_modules it will be preferred by npx automatically.
 */
export function runShadcn(args: string[], cwd: string): RunResult {
  const result = spawnSync('npx', ['shadcn@latest', ...args], {
    cwd,
    stdio: 'inherit',
    shell: false,
    env: process.env,
  })

  return { exitCode: result.status ?? 1 }
}
