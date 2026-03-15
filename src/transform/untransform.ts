import { Project, Node, SyntaxKind } from 'ts-morph'
import { parseCssModule } from './parse-css.js'

export interface UntransformResult {
  tsx: string
  /** true if the file was actually changed */
  changed: boolean
}

/**
 * Reverse of transformTsx — given a tsx file that uses CSS Modules
 * (className={styles.X}) and its companion .module.css content,
 * reconstructs the original inline Tailwind className strings.
 */
export function untransformTsx(
  tsxContent: string,
  cssContent: string,
  filename: string,
): UntransformResult {
  // Parse the CSS → Map<cssClassName, TailwindClass[]>
  const classMap = parseCssModule(cssContent)

  if (classMap.size === 0) {
    return { tsx: tsxContent, changed: false }
  }

  const project = new Project({
    useInMemoryFileSystem: true,
    skipFileDependencyResolution: true,
    compilerOptions: { jsx: 4, target: 99, module: 99, allowJs: true, skipLibCheck: true },
  })

  const sourceFile = project.createSourceFile(filename, tsxContent)
  let changed = false

  // ── Remove the styles import ──────────────────────────────────────────────
  const imports = sourceFile.getImportDeclarations()
  for (const imp of imports) {
    const moduleSpec = imp.getModuleSpecifierValue()
    if (moduleSpec.endsWith('.module.css')) {
      imp.remove()
      changed = true
      break
    }
  }

  // Re-parse after import removal since positions shifted
  const updatedContent = sourceFile.getFullText()

  // ── Replace className={styles.X} with className="..." ────────────────────
  // Work on the raw string with regex since the AST positions are now stale
  // after the import removal. Regex is safe here because the pattern is
  // extremely specific: className={styles.IDENTIFIER}
  const result = updatedContent.replace(
    /className=\{styles\.([A-Za-z][A-Za-z0-9_]*)\}/g,
    (match, cssClass) => {
      const classes = classMap.get(cssClass)
      if (!classes || classes.length === 0) return match  // leave unchanged

      changed = true
      const classStr = classes.join(' ')
      // Use double-quotes unless the string itself contains double-quotes
      const q = classStr.includes('"') ? "'" : '"'
      return `className=${q}${classStr}${q}`
    }
  )

  return { tsx: result, changed }
}
