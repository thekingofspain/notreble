import assert from 'node:assert/strict'
import { test } from 'node:test'
import { transformTsx } from '../src/transform/index.js'
import { parseVariant } from '../src/transform/css.js'

// ─── parseVariant ─────────────────────────────────────────────────────────────

test('base class has no variant', () => {
  assert.equal(parseVariant('flex'), null)
})

test('data-[highlighted] variant', () => {
  const r = parseVariant('data-[highlighted]:bg-accent')
  assert.deepEqual(r, { variant: 'data-[highlighted]', value: 'bg-accent' })
})

test('data-[state=open] variant', () => {
  const r = parseVariant('data-[state=open]:rotate-180')
  assert.deepEqual(r, { variant: 'data-[state=open]', value: 'rotate-180' })
})

test('hover: variant', () => {
  const r = parseVariant('hover:bg-muted')
  assert.deepEqual(r, { variant: 'hover', value: 'bg-muted' })
})

test('focus-visible: variant', () => {
  const r = parseVariant('focus-visible:ring-2')
  assert.deepEqual(r, { variant: 'focus-visible', value: 'ring-2' })
})

test('dark: variant', () => {
  const r = parseVariant('dark:text-white')
  assert.deepEqual(r, { variant: 'dark', value: 'text-white' })
})

test('sm: breakpoint variant', () => {
  const r = parseVariant('sm:text-lg')
  assert.deepEqual(r, { variant: 'sm', value: 'text-lg' })
})

test('disabled: variant', () => {
  const r = parseVariant('disabled:opacity-50')
  assert.deepEqual(r, { variant: 'disabled', value: 'opacity-50' })
})

test('arbitrary value with colon is NOT a variant — bg-[color:var(--x)]', () => {
  // The colon is inside brackets so depth > 0 — should not be parsed as variant
  assert.equal(parseVariant('bg-[color:var(--x)]'), null)
})

// ─── transformTsx ─────────────────────────────────────────────────────────────

test('injects css module import after last import', () => {
  const src = `
import * as React from 'react'
import { Combobox } from '@base-ui/react/combobox'

const Foo = () => <Combobox.Item className="flex text-sm" />
`.trim()

  const { tsx } = transformTsx(src, 'combobox')
  const lines = tsx.split('\n')
  const importIdx   = lines.findIndex(l => l.includes("from '@base-ui/react/combobox'"))
  const cssImportIdx = lines.findIndex(l => l.includes("import styles from './combobox.module.css'"))

  assert.ok(cssImportIdx > -1, 'css import should be present')
  assert.equal(cssImportIdx, importIdx + 1, 'css import should follow last import')
})

test('replaces string literal className with styles.X', () => {
  const src = `
import * as React from 'react'
const Foo = () => <Combobox.Item className="flex text-sm" />
`.trim()

  const { tsx } = transformTsx(src, 'combobox')
  assert.ok(!tsx.includes('"flex text-sm"'), 'original class string should be gone')
  assert.ok(tsx.includes('className={styles.Item}'), 'should use styles.Item')
})

test('generates base CSS rule', () => {
  const src = `
import * as React from 'react'
const Foo = () => <Combobox.Item className="flex text-sm rounded-sm" />
`.trim()

  const { css } = transformTsx(src, 'combobox')
  assert.ok(css.includes('.Item {'), 'should have .Item rule')
  assert.ok(css.includes('@apply flex text-sm rounded-sm'), 'should @apply base classes')
})

test('splits data-[highlighted] into attribute selector rule', () => {
  const src = `
import * as React from 'react'
const Foo = () => <Combobox.Item className="flex data-[highlighted]:bg-accent data-[highlighted]:text-white" />
`.trim()

  const { css } = transformTsx(src, 'combobox')
  assert.ok(css.includes('.Item[data-highlighted]'), 'should have attribute selector')
  assert.ok(css.includes('@apply bg-accent text-white'), 'should group same-variant classes')
})

test('splits data-[state=open] into quoted attribute selector', () => {
  const src = `
import * as React from 'react'
const Foo = () => <Icon className="data-[state=open]:rotate-180" />
`.trim()

  const { css } = transformTsx(src, 'combobox')
  assert.ok(css.includes('.Icon[data-state="open"]'), 'should use quoted value selector')
})

test('splits hover: into :hover rule', () => {
  const src = `
import * as React from 'react'
const Foo = () => <Combobox.Trigger className="bg-white hover:bg-gray-100" />
`.trim()

  const { css } = transformTsx(src, 'combobox')
  assert.ok(css.includes('.Trigger:hover'), 'should have :hover selector')
})

test('splits dark: into .dark ancestor rule', () => {
  const src = `
import * as React from 'react'
const Foo = () => <Combobox.Popup className="bg-white dark:bg-gray-900" />
`.trim()

  const { css } = transformTsx(src, 'combobox')
  assert.ok(css.includes('.dark .Popup'), 'should have .dark ancestor selector')
})

test('wraps sm: in @media rule', () => {
  const src = `
import * as React from 'react'
const Foo = () => <Combobox.Popup className="text-sm sm:text-base" />
`.trim()

  const { css } = transformTsx(src, 'combobox')
  assert.ok(css.includes('@media (min-width: 640px)'), 'should have @media rule')
})

test('maps plain <div> to styles.Root', () => {
  const src = `
import * as React from 'react'
const Foo = () => <div className="flex flex-col" />
`.trim()

  const { tsx } = transformTsx(src, 'combobox')
  assert.ok(tsx.includes('className={styles.Root}'), 'div should map to Root')
})

test('maps Combobox.Input to styles.Input (not styles.Root)', () => {
  const src = `
import * as React from 'react'
const Foo = () => <Combobox.Input className="flex h-10" />
`.trim()

  const { tsx } = transformTsx(src, 'combobox')
  assert.ok(tsx.includes('className={styles.Input}'), 'should use styles.Input')
  assert.ok(!tsx.includes('className={styles.Root}'), 'should not use styles.Root')
})

test('file with no className props is returned unchanged (no css import injected)', () => {
  const src = `
import * as React from 'react'
const Foo = () => <div>hello</div>
`.trim()

  const { tsx, css } = transformTsx(src, 'combobox')
  assert.equal(css, '', 'css should be empty')
  assert.ok(!tsx.includes('import styles'), 'no styles import should be injected')
})

test('merges duplicate cssClassName classes from two elements of the same part', () => {
  const src = `
import * as React from 'react'
const Foo = () => (
  <>
    <Combobox.Item className="flex text-sm" />
    <Combobox.Item className="cursor-default rounded-sm" />
  </>
)
`.trim()

  const { css } = transformTsx(src, 'combobox')
  const matches = (css.match(/\.Item \{/g) ?? []).length
  assert.equal(matches, 1, 'should produce exactly one .Item base rule')
  assert.ok(css.includes('@apply flex text-sm cursor-default rounded-sm'), 'should merge classes')
})
