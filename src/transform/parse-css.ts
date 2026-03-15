/**
 * Parses a notreble-generated .module.css file and returns a map of
 * cssClassName → flat list of Tailwind classes (variants re-prefixed).
 *
 * Input:
 *   .Item { @apply flex text-sm; }
 *   .Item[data-highlighted] { @apply bg-accent; }
 *   .Item:hover { @apply opacity-90; }
 *   .dark .Item { @apply bg-gray-900; }
 *   @media (min-width: 640px) { .Item { @apply text-base; } }
 *
 * Output:
 *   Map { "Item" => ["flex","text-sm","data-[highlighted]:bg-accent","hover:opacity-90","dark:bg-gray-900","sm:text-base"] }
 */
export function parseCssModule(css: string): Map<string, string[]> {
  const result = new Map<string, string[]>()
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '')

  // ── Split into top-level blocks ───────────────────────────────────────────
  // Walk character-by-character so we correctly handle nested braces in @media
  const blocks = splitBlocks(cleaned)

  for (const block of blocks) {
    if (block.type === 'media') {
      const prefix = breakpointFromPx(block.breakpoint)
      extractRules(block.inner).forEach(({ className, applyClasses }) => {
        append(result, className, applyClasses.map(c => `${prefix}:${c}`))
      })
    } else {
      extractRules(block.raw).forEach(({ selector, className, applyClasses }) => {
        const prefix = selectorToVariant(selector, className)
        append(result, className, prefix ? applyClasses.map(c => `${prefix}:${c}`) : applyClasses)
      })
    }
  }

  return result
}

// ─── Block splitter (handles nested braces in @media) ────────────────────────

interface RegularBlock { type: 'regular'; raw: string }
interface MediaBlock   { type: 'media'; breakpoint: number; inner: string }
type Block = RegularBlock | MediaBlock

function splitBlocks(css: string): Block[] {
  const blocks: Block[] = []
  let i = 0
  let regularAccum = ''

  while (i < css.length) {
    // Check for @media
    const mediaStart = css.indexOf('@media', i)
    if (mediaStart === -1) {
      regularAccum += css.slice(i)
      break
    }

    // Accumulate everything before this @media as a regular block
    regularAccum += css.slice(i, mediaStart)

    // Find the opening brace of the @media rule
    const openBrace = css.indexOf('{', mediaStart)
    if (openBrace === -1) break

    const condStr = css.slice(mediaStart, openBrace)

    // Walk forward counting brace depth to find the matching close brace
    let depth = 0
    let j = openBrace
    let innerStart = openBrace + 1

    while (j < css.length) {
      if (css[j] === '{') depth++
      else if (css[j] === '}') {
        depth--
        if (depth === 0) break
      }
      j++
    }

    const inner = css.slice(innerStart, j)
    const bpMatch = condStr.match(/min-width:\s*(\d+)px/)

    if (bpMatch) {
      blocks.push({ type: 'media', breakpoint: parseInt(bpMatch[1]), inner })
    }
    // (non min-width @media blocks ignored — we only generated min-width ones)

    i = j + 1
  }

  // Push any accumulated regular CSS
  if (regularAccum.trim()) {
    blocks.push({ type: 'regular', raw: regularAccum })
  }

  return blocks
}

// ─── Rule extraction ──────────────────────────────────────────────────────────

interface Rule {
  selector: string
  className: string
  applyClasses: string[]
}

function extractRules(css: string): Rule[] {
  const rules: Rule[] = []
  const ruleRegex = /([^{]+)\{([^}]*)\}/g
  let m: RegExpExecArray | null

  while ((m = ruleRegex.exec(css)) !== null) {
    const selector = m[1].trim()
    const body = m[2]

    const applyMatch = body.match(/@apply\s+([^;]+);?/)
    if (!applyMatch) continue

    const applyClasses = applyMatch[1].trim().split(/\s+/).filter(Boolean)
    if (applyClasses.length === 0) continue

    // Extract the component class name — always the LAST .ClassName in
    // the selector. For ".dark .Popup" we want "Popup", not "dark".
    const allMatches = [...selector.matchAll(/\.([A-Z][A-Za-z0-9_-]*)/g)]
    if (allMatches.length === 0) continue
    const className = allMatches[allMatches.length - 1][1]

    rules.push({ selector, className, applyClasses })
  }

  return rules
}

// ─── Selector → Tailwind variant prefix ──────────────────────────────────────

function selectorToVariant(selector: string, className: string): string | null {
  const base = `.${className}`

  if (selector === base) return null
  if (selector === `.dark ${base}`) return 'dark'

  // .group:pseudo .Item
  const groupMatch = selector.match(/^\.group([:\w-]+)\s+\./)
  if (groupMatch) return `group-${groupMatch[1].slice(1)}`

  // .Item[data-highlighted]
  const dam = selector.match(new RegExp(`^${escRe(base)}\\[data-([\\w-]+)\\]$`))
  if (dam) return `data-[${dam[1]}]`

  // .Item[data-state="open"]
  const dav = selector.match(new RegExp(`^${escRe(base)}\\[data-([\\w-]+)="([^"]+)"\\]$`))
  if (dav) return `data-[${dav[1]}=${dav[2]}]`

  // .Item[aria-selected="true"]
  const aria = selector.match(new RegExp(`^${escRe(base)}\\[aria-([\\w-]+)="true"\\]$`))
  if (aria) return `aria-[${aria[1]}]`

  // .Item:pseudo-class  (single colon)
  const pseudo = selector.match(new RegExp(`^${escRe(base)}:([\\w-]+)$`))
  if (pseudo) return pseudoToTailwind(pseudo[1])

  // .Item::pseudo-element
  const pseudoEl = selector.match(new RegExp(`^${escRe(base)}::([\\w-]+)$`))
  if (pseudoEl) return pseudoEl[1]

  return null
}

const PSEUDO_TO_TAILWIND: Record<string, string> = {
  'hover':          'hover',
  'focus':          'focus',
  'focus-within':   'focus-within',
  'focus-visible':  'focus-visible',
  'active':         'active',
  'visited':        'visited',
  'disabled':       'disabled',
  'checked':        'checked',
  'indeterminate':  'indeterminate',
  'required':       'required',
  'valid':          'valid',
  'invalid':        'invalid',
  'placeholder':    'placeholder',
  'first-child':    'first',
  'last-child':     'last',
}

function pseudoToTailwind(p: string): string {
  return PSEUDO_TO_TAILWIND[p] ?? p
}

const BREAKPOINT_TO_PREFIX: Record<number, string> = {
  640: 'sm', 768: 'md', 1024: 'lg', 1280: 'xl', 1536: '2xl',
}

function breakpointFromPx(px: number): string {
  return BREAKPOINT_TO_PREFIX[px] ?? `[${px}px]`
}

function append(map: Map<string, string[]>, key: string, values: string[]): void {
  map.set(key, [...(map.get(key) ?? []), ...values])
}

function escRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
