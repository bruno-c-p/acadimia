// Keeps the UI on the tokens in index.css: 5 colors, 6 font sizes, one radius,
// spacing on 4 8 12 16 24 32 48 px, no gradients and no one-off pixel values.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

const SRC = join(__dirname, '..')
const files = ['screens', 'lib']
  .flatMap((dir) => readdirSync(join(SRC, dir)).map((name) => join(dir, name)))
  .filter((path) => path.endsWith('.tsx'))
  .concat(['App.tsx', 'shell.tsx'])

const COLORS = new Set(['ink', 'surface', 'chalk', 'muted', 'lime'])
const SIZES = new Set(['xs', 'sm', 'base', 'lg', 'xl', '2xl'])
const STEPS = new Set(['0', '1', '2', '3', '4', '6', '8', '12', 'auto', 'px'])
const KEYWORDS = new Set(['transparent', 'current', 'inherit'])
const TEXT_OTHER = new Set(['center', 'left', 'right', 'ellipsis', 'clip', 'wrap', 'nowrap', 'balance', 'pretty'])
// Arbitrary values are only for things the scale can't say: safe areas and viewport math.
const ARBITRARY_OK = /env\(|dvh|cq|container-type/

function classes(source: string): string[] {
  const strings = source.match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g) ?? []
  return strings.flatMap((literal) => literal.slice(1, -1).replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)).filter(Boolean)
}

function problem(token: string): string | null {
  const bare = token.replace(/^(?:[a-z0-9-]+:)+/, '').replace(/^-/, '')
  if (/^[a-z][a-z0-9-]*-\[/.test(bare) && !ARBITRARY_OK.test(bare)) return 'one-off value'
  if (/gradient/.test(bare)) return 'gradient'
  let match = /^(bg|border|divide|fill|stroke|ring|outline|shadow|placeholder|caret|decoration)-([a-z]+(?:-\d+)?)(?:\/\d+)?$/.exec(bare)
  if (match && !/^(x|y|t|b|l|r|s|e|none|solid|dashed|dotted|double|hidden|collapse|separate|clip|origin|fixed|local|scroll|cover|contain|center|top|bottom|left|right|repeat|no-repeat|auto|lg|sm|md|xl|inset|offset|\d+)$/.test(match[2])) {
    if (!COLORS.has(match[2]) && !KEYWORDS.has(match[2])) return 'color outside the 5 tokens'
  }
  match = /^text-([a-z0-9]+)(?:\/\d+)?$/.exec(bare)
  if (match && !SIZES.has(match[1]) && !COLORS.has(match[1]) && !KEYWORDS.has(match[1]) && !TEXT_OTHER.has(match[1])) return 'size or color outside the scale'
  match = /^(?:[mp][xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left)-(.+)$/.exec(bare)
  if (match && /^[a-z0-9.]+$/.test(match[1]) && !STEPS.has(match[1])) return 'spacing off the scale'
  match = /^rounded(?:-([trblse]{1,2}))?(?:-([a-z0-9]+))?$/.exec(bare)
  if (match && !['lg', 'full', 'none'].includes(match[2] ?? '')) return 'radius outside lg/full'
  return null
}

describe('UI tokens', () => {
  test.each(files)('%s uses only the tokens', (path) => {
    const source = readFileSync(join(SRC, path), 'utf8')
    const found = classes(source)
      .map((token) => [token, problem(token)] as const)
      .filter(([, why]) => why !== null)
      .map(([token, why]) => `${token}: ${why}`)
    expect(found).toEqual([])
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  test('the theme defines exactly 5 colors and no gradients', () => {
    const css = readFileSync(join(SRC, 'index.css'), 'utf8')
    expect(css.match(/--color-[a-z0-9-]+:\s*#/g)).toHaveLength(5)
    expect(css).not.toMatch(/gradient\(/)
  })

  test('the checker catches what it should', () => {
    expect(problem('mt-[18px]')).toBe('one-off value')
    expect(problem('text-[13px]')).toBe('one-off value')
    expect(problem('pt-[max(2rem,env(safe-area-inset-top))]')).toBeNull()
    expect(problem('bg-red-500')).toBe('color outside the 5 tokens')
    expect(problem('hover:text-warn')).toBe('size or color outside the scale')
    expect(problem('text-3xl')).toBe('size or color outside the scale')
    expect(problem('gap-5')).toBe('spacing off the scale')
    expect(problem('rounded-2xl')).toBe('radius outside lg/full')
    expect(problem('bg-gradient-to-r')).toBe('gradient')
    expect(problem('bg-muted/30')).toBeNull()
    expect(problem('-top-1')).toBeNull()
    expect(problem('rounded-t-lg')).toBeNull()
  })
})
