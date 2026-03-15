import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import type { Config } from './types.js'
import { DEFAULT_CONFIG } from './types.js'

const CONFIG_FILES = [
  'notreble.config.ts',
  'notreble.config.js',
  'notreble.config.mjs',
]

export async function loadConfig(cwd: string): Promise<Config> {
  for (const filename of CONFIG_FILES) {
    const full = path.join(cwd, filename)
    if (!existsSync(full)) continue

    try {
      const mod = await import(pathToFileURL(full).href)
      const userConfig = mod.default ?? mod
      return { ...DEFAULT_CONFIG, ...userConfig }
    } catch (err) {
      console.warn(`notreble: failed to load config from ${filename}:`, err)
    }
  }

  return { ...DEFAULT_CONFIG }
}
