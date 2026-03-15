export interface CssRule {
  selector: string
  classes: string[]
}

/**
 * Given a map of cssClassName → raw Tailwind class strings,
 * returns a map of cssClassName → ordered CSS rules ready to render.
 *
 * Multiple elements that share the same cssClassName (e.g. two <Combobox.Item>
 * instances) have their classes merged and deduplicated into one rule set.
 */
export function buildCssRules(
  infos: Array<{ cssClassName: string; classes: string[] }>
): Map<string, CssRule[]> {
  // Merge classes for the same cssClassName
  const merged = new Map<string, string[]>()
  for (const { cssClassName, classes } of infos) {
    const existing = merged.get(cssClassName) ?? []
    merged.set(cssClassName, [...existing, ...classes])
  }

  const result = new Map<string, CssRule[]>()
  for (const [cssClassName, classes] of merged) {
    const deduped = [...new Set(classes)]
    result.set(cssClassName, splitIntoRules(cssClassName, deduped))
  }
  return result
}

/** Split a flat list of Tailwind classes into base + variant-grouped CSS rules */
function splitIntoRules(cssClassName: string, classes: string[]): CssRule[] {
  const base: string[] = []
  // variant string → classes that belong under it
  const variantBuckets = new Map<string, string[]>()

  for (const cls of classes) {
    const v = parseVariant(cls)
    if (v) {
      const bucket = variantBuckets.get(v.variant) ?? []
      bucket.push(v.value)
      variantBuckets.set(v.variant, bucket)
    } else {
      base.push(cls)
    }
  }

  const rules: CssRule[] = []

  if (base.length > 0) {
    rules.push({ selector: `.${cssClassName}`, classes: base })
  }

  for (const [variant, variantClasses] of variantBuckets) {
    rules.push({
      selector: buildSelector(cssClassName, variant),
      classes: variantClasses,
    })
  }

  return rules
}

interface VariantMatch {
  variant: string
  value: string
}

/**
 * Determine whether a Tailwind class has a variant prefix.
 * Exported for testing.
 * Handles data-[x]: variants, pseudo-classes, dark:, responsive:, etc.
 * Skips colons that appear inside arbitrary values like bg-[color:var(--x)].
 */
export function parseVariant(cls: string): VariantMatch | null {
  // Walk the string to find the first ':' at bracket depth 0
  let depth = 0
  let colonIdx = -1

  for (let i = 0; i < cls.length; i++) {
    const ch = cls[i]
    if (ch === '[') depth++
    else if (ch === ']') depth--
    else if (ch === ':' && depth === 0) { colonIdx = i; break }
  }

  if (colonIdx < 1) return null

  const variant = cls.slice(0, colonIdx)
  const value   = cls.slice(colonIdx + 1)
  if (!value) return null

  // Only treat as a variant if it matches known patterns
  if (
    PSEUDO_MAP[variant] !== undefined  ||
    BREAKPOINTS[variant] !== undefined ||
    variant === 'dark'                 ||
    variant.startsWith('data-[')       ||
    variant.startsWith('aria-[')       ||
    variant.startsWith('group-')       ||
    variant.startsWith('peer-')        ||
    variant.startsWith('[')            // arbitrary variant e.g. [@supports(...)]:
  ) {
    return { variant, value }
  }

  return null
}

const PSEUDO_MAP: Record<string, string> = {
  hover:           ':hover',
  focus:           ':focus',
  'focus-within':  ':focus-within',
  'focus-visible': ':focus-visible',
  active:          ':active',
  visited:         ':visited',
  disabled:        ':disabled',
  checked:         ':checked',
  indeterminate:   ':indeterminate',
  required:        ':required',
  valid:           ':valid',
  invalid:         ':invalid',
  placeholder:     '::placeholder',
  before:          '::before',
  after:           '::after',
  first:           ':first-child',
  last:            ':last-child',
  odd:             ':nth-child(odd)',
  even:            ':nth-child(even)',
}

const BREAKPOINTS: Record<string, string> = {
  sm:  '640px',
  md:  '768px',
  lg:  '1024px',
  xl:  '1280px',
  '2xl': '1536px',
}

function buildSelector(cssClassName: string, variant: string): string {
  // data-[highlighted]  → .Item[data-highlighted]
  // data-[state=open]   → .Item[data-state="open"]
  if (variant.startsWith('data-[') && variant.endsWith(']')) {
    const inner = variant.slice(6, -1)
    if (inner.includes('=')) {
      const eqIdx = inner.indexOf('=')
      const attr = inner.slice(0, eqIdx)
      const val  = inner.slice(eqIdx + 1)
      return `.${cssClassName}[data-${attr}="${val}"]`
    }
    return `.${cssClassName}[data-${inner}]`
  }

  // aria-[selected]     → .Item[aria-selected="true"]
  if (variant.startsWith('aria-[') && variant.endsWith(']')) {
    const inner = variant.slice(6, -1)
    return `.${cssClassName}[aria-${inner}="true"]`
  }

  // dark:               → .dark .Item   (shadcn uses class strategy)
  if (variant === 'dark') return `.dark .${cssClassName}`

  // hover:, focus-visible:, etc.
  if (PSEUDO_MAP[variant]) return `.${cssClassName}${PSEUDO_MAP[variant]}`

  // sm:, md:, lg:, etc.
  if (BREAKPOINTS[variant]) {
    // We use a sentinel prefix so renderCss can wrap it in @media
    return `@media|${BREAKPOINTS[variant]}|.${cssClassName}`
  }

  // group-hover:  → .group:hover .Item
  if (variant.startsWith('group-')) {
    const pseudo = variant.slice(6)
    const mapped = PSEUDO_MAP[pseudo] ?? `:${pseudo}`
    return `.group${mapped} .${cssClassName}`
  }

  // Fallback — treat as attribute selector
  return `.${cssClassName}[${variant}]`
}

/** Render the collected CSS rules into a CSS Modules string */
export function renderCss(rulesMap: Map<string, CssRule[]>): string {
  let out = '/* Generated by notreble — do not edit manually */\n\n'

  for (const rules of rulesMap.values()) {
    for (const { selector, classes } of rules) {
      if (selector.startsWith('@media|')) {
        // "@media|640px|.Item"
        const [, breakpoint, sel] = selector.split('|')
        out += `@media (min-width: ${breakpoint}) {\n`
        out += `  ${sel} {\n`
        out += `    @apply ${classes.join(' ')};\n`
        out += `  }\n`
        out += `}\n\n`
      } else {
        out += `${selector} {\n`
        out += `  @apply ${classes.join(' ')};\n`
        out += `}\n\n`
      }
    }
  }

  return out
}
