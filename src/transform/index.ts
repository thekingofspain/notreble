import { parseComponent } from './parse.js'
import { buildCssRules, renderCss } from './css.js'

export interface TransformResult {
  tsx: string
  css: string
}

/**
 * Main entry point.
 *
 * Given the raw content of a shadcn .tsx file and the component name
 * (e.g. "combobox"), returns:
 *   - `tsx`  — the rewritten TSX with className={styles.X}
 *   - `css`  — the generated .module.css content
 */
export function transformTsx(content: string, componentName: string): TransformResult {
  const infos = parseComponent(content, `${componentName}.tsx`)

  if (infos.length === 0) {
    return { tsx: content, css: '' }
  }

  // Build CSS
  const rulesMap = buildCssRules(infos)
  const css = renderCss(rulesMap)

  // Rewrite TSX — replace className attributes from end → start
  // so that earlier positions aren't invalidated by length changes.
  const sorted = [...infos].sort((a, b) => b.attrStart - a.attrStart)

  let tsx = content
  for (const { cssClassName, attrStart, attrEnd } of sorted) {
    const replacement = `className={styles.${cssClassName}}`
    tsx = tsx.slice(0, attrStart) + replacement + tsx.slice(attrEnd)
  }

  // Insert the CSS module import after the last existing import
  const cssImport = `import styles from './${componentName}.module.css'\n`
  tsx = insertAfterLastImport(tsx, cssImport)

  return { tsx, css }
}

/**
 * Insert a new import line immediately after the last `import` statement
 * in the file (or at the very top if there are none).
 */
function insertAfterLastImport(content: string, importLine: string): string {
  const lines = content.split('\n')
  let lastImportIdx = -1

  for (let i = 0; i < lines.length; i++) {
    // Match bare import statements, not e.g. // import ...
    if (/^import\s/.test(lines[i].trim())) {
      lastImportIdx = i
    }
  }

  if (lastImportIdx === -1) {
    return importLine + content
  }

  lines.splice(lastImportIdx + 1, 0, importLine.trimEnd())
  return lines.join('\n')
}
