import { readdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import pc from 'picocolors'
import { untransformTsx } from '../transform/untransform.js'
import { resolveUiDir } from './bass.js'
import type { Config } from '../types.js'

export interface TrebleOptions {
  cwd: string
  yes: boolean
  /** If true, keep the .module.css file rather than deleting it */
  keepCss: boolean
  config: Config
}

/**
 * `notreble treble` — put the treble back.
 *
 * Finds every .tsx in the ui directory that has a sibling .module.css,
 * reverses the CSS Modules transform (reconstructs inline Tailwind classNames),
 * and removes the .module.css file.
 */
export async function runTreble(opts: TrebleOptions): Promise<void> {
  const uiDir = resolveUiDir(opts.cwd)
  if (!uiDir || !existsSync(uiDir)) {
    console.error(pc.red('Could not resolve the ui directory from components.json.'))
    process.exit(1)
  }

  const files = readdirSync(uiDir)
    .filter(f => f.endsWith('.tsx'))
    .map(f => path.join(uiDir, f))

  // Only process tsx files that have a companion .module.css
  const candidates = files.filter(f => existsSync(f.replace(/\.tsx$/, '.module.css')))

  if (candidates.length === 0) {
    console.log('')
    console.log(pc.cyan('notreble treble') + pc.dim(' › no transformed components found — nothing to do'))
    console.log('')
    return
  }

  console.log('')
  console.log(
    pc.cyan('notreble treble') +
    pc.dim(` › restoring ${candidates.length} component${candidates.length > 1 ? 's' : ''} in ${path.relative(opts.cwd, uiDir)}/`)
  )
  if (!opts.keepCss) {
    console.log(pc.dim('  .module.css files will be deleted'))
  }
  console.log('')

  let restored = 0
  let skipped = 0
  let unchanged = 0

  for (const tsxPath of candidates) {
    const componentName = path.basename(tsxPath, '.tsx')
    const cssPath = tsxPath.replace(/\.tsx$/, '.module.css')

    let tsxContent: string
    let cssContent: string

    try {
      tsxContent = readFileSync(tsxPath, 'utf-8')
      cssContent = readFileSync(cssPath, 'utf-8')
    } catch (err) {
      console.log('  ' + pc.yellow('⚠') + ' ' + pc.dim(componentName) + pc.dim(` (read error: ${err})`))
      skipped++
      continue
    }

    const { tsx, changed } = untransformTsx(tsxContent, cssContent, `${componentName}.tsx`)

    if (!changed) {
      console.log('  ' + pc.dim('–') + ' ' + pc.dim(componentName) + pc.dim(' (no styles.X references found)'))
      unchanged++
      continue
    }

    try {
      writeFileSync(tsxPath, tsx, 'utf-8')

      if (!opts.keepCss) {
        rmSync(cssPath)
        console.log(
          '  ' + pc.magenta('♪') + ' ' + pc.white(componentName + '.tsx') +
          pc.dim(' ← inline Tailwind restored, .module.css removed')
        )
      } else {
        console.log(
          '  ' + pc.magenta('♪') + ' ' + pc.white(componentName + '.tsx') +
          pc.dim(' ← inline Tailwind restored')
        )
      }
      restored++
    } catch (err) {
      console.log('  ' + pc.yellow('⚠') + ' ' + pc.dim(componentName) + pc.dim(` (write error: ${err})`))
      skipped++
    }
  }

  console.log('')
  console.log(
    pc.magenta(`  ${restored} restored`) +
    (unchanged > 0 ? pc.dim(`, ${unchanged} unchanged`) : '') +
    (skipped > 0   ? pc.dim(`, ${skipped} skipped`) : '')
  )
  console.log('')
}
