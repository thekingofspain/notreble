import { Project, Node, SyntaxKind } from 'ts-morph'

export interface ClassInfo {
  /** e.g. "Combobox.Item", "div" */
  tagName: string
  /** Derived CSS class name e.g. "Item" */
  cssClassName: string
  /** All raw Tailwind classes found */
  classes: string[]
  /** Start offset in source string for the full className attr */
  attrStart: number
  /** End offset in source string for the full className attr */
  attrEnd: number
}

export function parseComponent(content: string, filename: string): ClassInfo[] {
  const project = new Project({
    useInMemoryFileSystem: true,
    skipFileDependencyResolution: true,
    compilerOptions: {
      jsx: 4,       // ReactJSX
      target: 99,   // ESNext
      module: 99,   // ESNext
      allowJs: true,
      skipLibCheck: true,
    },
  })

  const sourceFile = project.createSourceFile(filename, content)
  const infos: ClassInfo[] = []

  const elements = [
    ...sourceFile.getDescendantsOfKind(SyntaxKind.JsxOpeningElement),
    ...sourceFile.getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement),
  ]

  for (const element of elements) {
    const tagName = element.getTagNameNode().getText()
    const classAttr = element.getAttribute('className')

    if (!classAttr || !Node.isJsxAttribute(classAttr)) continue

    const initializer = classAttr.getInitializer()
    if (!initializer) continue

    const rawClasses = extractRawClasses(initializer)
    if (!rawClasses.trim()) continue

    infos.push({
      tagName,
      cssClassName: deriveClassName(tagName),
      classes: rawClasses.trim().split(/\s+/).filter(Boolean),
      attrStart: classAttr.getStart(),
      attrEnd: classAttr.getEnd(),
    })
  }

  return infos
}

import type { JsxAttribute } from 'ts-morph'

type ClassInitializer = NonNullable<ReturnType<JsxAttribute['getInitializer']>>

function extractRawClasses(initializer: ClassInitializer): string {
  // className="flex text-sm ..."
  if (Node.isStringLiteral(initializer)) {
    return initializer.getLiteralValue()
  }

  if (Node.isJsxExpression(initializer)) {
    const expr = initializer.getExpression()
    if (!expr) return ''

    // className={"flex text-sm"}
    if (Node.isStringLiteral(expr)) {
      return expr.getLiteralValue()
    }

    // className={cn("flex", "text-sm", someVar, ...)}
    // Extract only the static string literal arguments
    if (Node.isCallExpression(expr)) {
      return expr
        .getArguments()
        .filter(Node.isStringLiteral)
        .map(a => a.getLiteralValue())
        .join(' ')
    }
  }

  return ''
}

// HTML intrinsic elements — only rename to "Root" when the WHOLE tagName is
// a lowercase HTML element, not when it's the tail of a component path like
// Combobox.Input (which should map to "Input", not "Root").
const INTRINSICS = new Set([
  'div', 'span', 'button', 'input', 'ul', 'ol', 'li',
  'nav', 'aside', 'main', 'section', 'article',
  'header', 'footer', 'form', 'label', 'p', 'a',
])

function deriveClassName(tagName: string): string {
  if (INTRINSICS.has(tagName)) return 'Root'
  const parts = tagName.split('.')
  return parts[parts.length - 1]
}
