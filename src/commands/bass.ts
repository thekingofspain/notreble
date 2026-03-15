import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import pc from 'picocolors'
import { transformTsx } from '../transform/index.js'
import type { Config } from '../types.js'

export interface BassOptions {
  cwd: string
  yes: boolean
  config: Config
}

/**
 * `notreble bass` — walk every .tsx in the ui directory and run the
 * CSS Modules transform on files that haven't been transformed yet.
 */
export async function runBass(opts: BassOptions): Promise<void> {
  const uiDir = resolveUiDir(opts.cwd)
  if (!uiDir || !existsSync(uiDir)) {
    console.error(pc.red('Could not resolve the ui directory from components.json.'))
    process.exit(1)
  }

  const files = readdirSync(uiDir)
    .filter(f => f.endsWith('.tsx'))
    .map(f => path.join(uiDir, f))

  const pending = files.filter(f => !isAlreadyTransformed(f, uiDir))

  if (pending.length === 0) {
    console.log('')
    console.log(pc.cyan('notreble bass') + pc.dim(' › all components already transformed — nothing to do'))
    console.log('')
    return
  }

  console.log('')
  console.log(pc.cyan('notreble bass') + pc.dim(` › transforming ${pending.length} component${pending.length > 1 ? 's' : ''} in ${path.relative(opts.cwd, uiDir)}/`))
  console.log('')

  let transformed = 0
  let skipped = 0

  for (const tsxPath of pending) {
    const componentName = path.basename(tsxPath, '.tsx')

    if (opts.config.exclude.some(p => matchGlob(p, path.relative(opts.cwd, tsxPath)))) {
      console.log('  ' + pc.dim('–') + ' ' + pc.dim(componentName) + pc.dim(' (excluded)'))
      skipped++
      continue
    }

    const content = readFileSync(tsxPath, 'utf-8')
    const { tsx, css } = transformTsx(content, componentName)

    if (!css.trim()) {
      console.log('  ' + pc.dim('–') + ' ' + pc.dim(componentName) + pc.dim(' (no classNames found)'))
      skipped++
      continue
    }

    const cssPath = tsxPath.replace(/\.tsx$/, '.module.css')
    writeFileSync(tsxPath, tsx, 'utf-8')
    writeFileSync(cssPath, css, 'utf-8')

    console.log(
      '  ' + pc.green('♩') + ' ' + pc.white(componentName + '.tsx') +
      pc.dim(' → ') + pc.dim(componentName + '.module.css')
    )
    transformed++
  }

  console.log('')
  console.log(
    pc.green(`  ${transformed} transformed`) +
    (skipped > 0 ? pc.dim(`, ${skipped} skipped`) : '')
  )
  console.log('')
}

// #region helpers

/**
 * A file is considered already transformed if:
 *   - it imports styles from a .module.css file, OR
 *   - a sibling .module.css already exists
 */
function isAlreadyTransformed(tsxPath: string, uiDir: string): boolean {
  const cssPath = tsxPath.replace(/\.tsx$/, '.module.css')
  if (existsSync(cssPath)) return true

  try {
    const content = readFileSync(tsxPath, 'utf-8')
    return content.includes('.module.css')
  } catch {
    return false
  }
}

function matchGlob(pattern: string, filePath: string): boolean {
  const regex = new RegExp(
    '^' +
    pattern
      .replace(/\./g, '\\.')
      .replace(/\*\*/g, '.+')
      .replace(/\*/g, '[^/]+') +
    '$'
  )
  return regex.test(filePath)
}

export function resolveUiDir(cwd: string): string | null {
  const configPath = path.join(cwd, 'components.json')
  if (!existsSync(configPath)) return null
  try {
    const config = JSON.parse(readFileSync(configPath, 'utf-8')) as {
      aliases?: { ui?: string }
    }
    const alias = config.aliases?.ui ?? '@/components/ui'
    const relative = alias
      .replace(/^@\//, 'src/')
      .replace(/^~\//, '')
      .replace(/^\//, '')
    return path.join(cwd, relative)
  } catch {
    return null
  }
}
// #endregion helpers