import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import pc from 'picocolors'
import { transformTsx } from './transform/index.js'
import type { HookContext, WrittenFile } from './types.js'

interface TransformedFile {
  tsxPath: string
  cssPath: string
}

/**
 * After-hook: called once shadcn has finished writing files.
 * Finds every new/modified .tsx file in context.written,
 * transforms it in-place, and writes a sibling .module.css.
 */
export async function runPostHook(ctx: HookContext): Promise<void> {
  if (!ctx.config.enabled) return

  const tsxFiles = ctx.written.filter(f => f.path.endsWith('.tsx'))

  if (tsxFiles.length === 0) {
    log(ctx, 'no .tsx files written — nothing to transform')
    return
  }

  const transformed: TransformedFile[] = []
  const skipped: string[] = []

  for (const written of tsxFiles) {
    const result = await transformFile(written, ctx)

    if (result) {
      transformed.push(result)
    } else {
      skipped.push(written.path)
    }
  }

  printSummary(transformed, skipped, ctx)
}

async function transformFile(
  written: WrittenFile,
  ctx: HookContext,
): Promise<TransformedFile | null> {
  const { path: tsxPath } = written

  // Skip files matching exclude patterns
  if (isExcluded(tsxPath, ctx)) return null

  let content: string
  try {
    content = readFileSync(tsxPath, 'utf-8')
  } catch {
    console.warn(pc.yellow(`  ⚠ could not read ${rel(tsxPath, ctx.cwd)}`))
    return null
  }

  const componentName = path.basename(tsxPath, '.tsx')
  const { tsx, css } = transformTsx(content, componentName)

  // If no classNames were found there is nothing to do
  if (!css.trim()) return null

  const cssPath = tsxPath.replace(/\.tsx$/, '.module.css')

  try {
    writeFileSync(tsxPath, tsx, 'utf-8')
    writeFileSync(cssPath, css, 'utf-8')
  } catch (err) {
    console.warn(pc.yellow(`  ⚠ could not write ${rel(tsxPath, ctx.cwd)}: ${err}`))
    return null
  }

  return { tsxPath, cssPath }
}

function isExcluded(filePath: string, ctx: HookContext): boolean {
  if (ctx.config.exclude.length === 0) return false
  const relative = rel(filePath, ctx.cwd)
  return ctx.config.exclude.some(pattern => {
    // Simple glob: support * and **
    const regex = new RegExp(
      '^' +
      pattern
        .replace(/\./g, '\\.')
        .replace(/\*\*/g, '.+')
        .replace(/\*/g, '[^/]+') +
      '$'
    )
    return regex.test(relative)
  })
}

function printSummary(
  transformed: TransformedFile[],
  skipped: string[],
  ctx: HookContext,
): void {
  if (transformed.length === 0 && skipped.length === 0) return

  console.log('')
  console.log(pc.cyan('notremble') + pc.dim(' › post-hook'))

  for (const { tsxPath, cssPath } of transformed) {
    console.log(
      '  ' + pc.green('✔') +
      ' ' + pc.white(rel(tsxPath, ctx.cwd)) +
      pc.dim(' → classes extracted')
    )
    console.log(
      '  ' + pc.green('+') +
      ' ' + pc.dim(rel(cssPath, ctx.cwd))
    )
  }

  for (const p of skipped) {
    console.log(
      '  ' + pc.dim('–') +
      ' ' + pc.dim(rel(p, ctx.cwd)) +
      pc.dim(' (skipped — no classNames found)')
    )
  }

  console.log('')
}

function log(ctx: HookContext, msg: string): void {
  if (process.env.SHADCN_CSS_DEBUG) {
    console.log(pc.dim(`notremble: ${msg}`))
  }
}

function rel(filePath: string, cwd: string): string {
  return path.relative(cwd, filePath)
}
