import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

// The UI is built only from the tokens in index.css: 5 colors, one spacing scale, one type scale.
// Tailwind already drops any class outside the theme, so an off-scale class does nothing on screen.
// These tests make that a failure instead of a silent no-op, and close the ways around the theme
// (arbitrary values, alpha tints, hard-coded colors, shadows and gradients).

const SRC = fileURLToPath(new URL('..', import.meta.url))

function files(dir: string, extension: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return files(path, extension)
    return entry.name.endsWith(extension) ? [path] : []
  })
}

const css = readFileSync(join(SRC, 'index.css'), 'utf8')
const theme = /@theme \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
const keys = (prefix: string) => [...theme.matchAll(new RegExp(`^\\s*--${prefix}-([a-z0-9]+):`, 'gm'))].map((match) => match[1])

const COLORS = ['ink', 'surface', 'chalk', 'muted', 'lime']
const SPACING = ['0', '1', '2', '3', '4', '6', '8', '11', '12', '14']
const screens = files(SRC, '.tsx').map((path) => ({ path: path.slice(SRC.length), text: readFileSync(path, 'utf8') }))

function offenders(pattern: RegExp, allowed: (match: RegExpExecArray) => boolean = () => false): string[] {
  return screens.flatMap(({ path, text }) => [...text.matchAll(pattern)].filter((match) => !allowed(match)).map((match) => `${path}: ${match[0].trim()}`))
}

test('the theme has 5 colors, 7 spacing steps plus 2 control heights, 2 text sizes, 3 radii, 3 layout widths and 1 breakpoint', () => {
  expect(keys('color')).toEqual(COLORS)
  expect(keys('spacing').sort((a, b) => Number(a) - Number(b))).toEqual(SPACING)
  expect(keys('text')).toEqual(['sm', 'base'])
  expect(keys('radius')).toEqual(['sm', 'md', 'lg'])
  expect(keys('container')).toEqual(['column', 'rail', 'sheet'])
  expect(keys('breakpoint')).toEqual(['lg'])
  expect([...css.matchAll(/@utility (display-[a-z]+)/g)].map((match) => match[1])).toEqual(['display-sm', 'display-md', 'display-lg', 'display-xl'])
})

test('colors are written only as tokens', () => {
  const outsideTheme = css.replace(theme, '')
  expect(outsideTheme.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/gi)).toBeNull()
  expect(offenders(/#[0-9a-f]{6}\b|rgba?\(|hsla?\(/gi)).toEqual([])
})

test('no arbitrary values, alpha tints, shadows, gradients or blurs', () => {
  // A class like w-[104px], text-[13px] or bg-[#123] goes around the theme.
  expect(offenders(/[\w:/-]+-\[[^\]\s'"`]+\]|\[[a-z-]+:[^\]\s]+\]/g)).toEqual([])
  expect(offenders(/\b(?:bg|text|border|fill|stroke|divide|ring|outline)-(?:ink|surface|chalk|muted|lime)\/\d+/g)).toEqual([])
  expect(offenders(/(?<![\w-])(?:shadow|drop-shadow|blur|backdrop-blur|bg-gradient|bg-linear|bg-radial|bg-conic)-[a-z0-9-]+|(?<![\w-])opacity-\d+/g)).toEqual([])
  expect(css).not.toMatch(/gradient|box-shadow|text-shadow/)
})

test('spacing and size classes use the scale', () => {
  const sized = /(?<![\w-])-?(?:m[trblxy]?|p[trblxy]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|w|h|size|min-w|min-h|max-w|max-h|basis|translate-[xy])-(\d+(?:\.\d+)?)(?![\w/.-])/g
  expect(offenders(sized, (match) => SPACING.includes(match[1]))).toEqual([])
  expect(offenders(/(?<![\w-])(?:sm|md|xl|2xl):[a-z-]/g)).toEqual([])
  // Named widths: only the ones the theme declares (max-w-column, w-rail), not Tailwind's own xs to 7xl.
  expect(offenders(/(?<![\w-])(?:w|min-w|max-w|basis)-(?:\d?xs|sm|md|lg|\d?xl|prose|screen-[a-z0-9]+)(?![\w-])/g)).toEqual([])
})

test('type, radius and color classes use the scale', () => {
  expect(offenders(/(?<![\w-])text-(?:xs|lg|xl|\dxl)\b|(?<![\w-])(?:leading|tracking)-[a-z0-9-]+|(?<![\w-])font-(?:thin|extralight|light|medium|bold|extrabold|black)\b/g)).toEqual([])
  expect(offenders(/(?<![\w-])rounded(?:-[trblse]{1,2})?(?:-(?:none|xs|xl|\dxl))?(?![\w-])/g)).toEqual([])
  const colored = /(?<![\w-])(?:bg|text|border|fill|stroke|divide|ring|outline|decoration|caret|accent|placeholder)-(white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|line|warn|surface-2)\b/g
  expect(offenders(colored)).toEqual([])
})
