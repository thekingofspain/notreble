import assert from 'node:assert/strict'
import { test } from 'node:test'
import { writeFileSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { snapshot, diff } from '../src/snapshot.js'

// ─── snapshot / diff ──────────────────────────────────────────────────────────

test('snapshot finds .tsx files', () => {
  const dir = makeTmpDir()
  write(dir, 'a.tsx', 'content')
  write(dir, 'b.ts', 'content')
  write(dir, 'c.js', 'content')     // should be ignored

  const snap = snapshot(dir)
  assert.ok(snap.has(path.join(dir, 'a.tsx')), 'a.tsx should be in snapshot')
  assert.ok(snap.has(path.join(dir, 'b.ts')),  'b.ts should be in snapshot')
  assert.ok(!snap.has(path.join(dir, 'c.js')), 'c.js should not be in snapshot')
  cleanup(dir)
})

test('snapshot ignores node_modules', () => {
  const dir = makeTmpDir()
  write(dir, 'node_modules/some-pkg/index.tsx', 'content')
  write(dir, 'src/button.tsx', 'content')

  const snap = snapshot(dir)
  const keys = [...snap.keys()]
  assert.ok(!keys.some(k => k.includes('node_modules')), 'node_modules should be excluded')
  assert.ok(keys.some(k => k.endsWith('button.tsx')), 'src/button.tsx should be included')
  cleanup(dir)
})

test('diff returns new files', () => {
  const dir = makeTmpDir()
  const before = snapshot(dir)

  // Simulate shadcn writing a new file
  write(dir, 'combobox.tsx', '"use client"')

  const after = snapshot(dir)
  const changed = diff(before, after)

  assert.equal(changed.length, 1)
  assert.ok(changed[0].path.endsWith('combobox.tsx'))
  assert.equal(changed[0].mtimeBefore, undefined, 'new file has no prior mtime')
  cleanup(dir)
})

test('diff returns modified files', async () => {
  const dir = makeTmpDir()
  write(dir, 'button.tsx', 'original')

  const before = snapshot(dir)

  // Small sleep to ensure mtime changes
  await new Promise(r => setTimeout(r, 10))
  write(dir, 'button.tsx', 'updated content')

  const after = snapshot(dir)
  const changed = diff(before, after)

  assert.equal(changed.length, 1)
  assert.ok(changed[0].path.endsWith('button.tsx'))
  assert.ok(changed[0].mtimeBefore !== undefined, 'modified file has prior mtime')
  cleanup(dir)
})

test('diff ignores unchanged files', async () => {
  const dir = makeTmpDir()
  write(dir, 'button.tsx', 'unchanged')

  const before = snapshot(dir)

  // No changes
  await new Promise(r => setTimeout(r, 10))

  const after = snapshot(dir)
  const changed = diff(before, after)

  assert.equal(changed.length, 0)
  cleanup(dir)
})

test('diff finds multiple changed files', () => {
  const dir = makeTmpDir()
  const before = snapshot(dir)

  write(dir, 'button.tsx', 'button')
  write(dir, 'dialog.tsx', 'dialog')
  write(dir, 'button.module.css', '.Button {}')

  const after = snapshot(dir)
  const changed = diff(before, after)

  assert.equal(changed.length, 3)
  cleanup(dir)
})

// ─── helpers ─────────────────────────────────────────────────────────────────

function makeTmpDir(): string {
  const dir = path.join(os.tmpdir(), `notremble-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(dir, { recursive: true })
  return dir
}

function write(dir: string, filePath: string, content: string): void {
  const full = path.join(dir, filePath)
  mkdirSync(path.dirname(full), { recursive: true })
  writeFileSync(full, content, 'utf-8')
}

function cleanup(dir: string): void {
  rmSync(dir, { recursive: true, force: true })
}
