import { statSync, readdirSync } from 'node:fs'
import path from 'node:path'
import type { WrittenFile } from './types.js'

export type Snapshot = Map<string, number>  // filepath → mtime ms

/**
 * Walk a directory tree and record mtime of every .ts/.tsx file.
 * Ignores node_modules and .git.
 */
export function snapshot(dir: string): Snapshot {
  const map: Snapshot = new Map()
  walk(dir, map)
  return map
}

function walk(dir: string, map: Snapshot): void {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue

    const full = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      walk(full, map)
    } else if (entry.isFile() && /\.(tsx?|css)$/.test(entry.name)) {
      try {
        map.set(full, statSync(full).mtimeMs)
      } catch {
        // ignore files we can't stat
      }
    }
  }
}

/**
 * Compare before/after snapshots and return files that were
 * added or modified.
 */
export function diff(before: Snapshot, after: Snapshot): WrittenFile[] {
  const results: WrittenFile[] = []

  for (const [filePath, mtimeAfter] of after) {
    const mtimeBefore = before.get(filePath)

    // New file (didn't exist before)
    if (mtimeBefore === undefined) {
      results.push({ path: filePath, mtimeBefore: undefined })
      continue
    }

    // Modified file
    if (mtimeAfter > mtimeBefore) {
      results.push({ path: filePath, mtimeBefore })
    }
  }

  return results
}
