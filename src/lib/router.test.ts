import { describe, expect, it } from 'vitest'
import { navKind, parse } from './router'

const kind = (from: string, to: string) => navKind(parse(from), parse(to))

describe('navKind', () => {
  it('troca de aba na hora', () => {
    expect(kind('#/', '#/ranking')).toBe(null)
    expect(kind('#/perfil', '#/montar')).toBe(null)
    expect(kind('#/montar', '#/montar/2026-12-01')).toBe(null)
  })

  it('entra numa sub-tela empurrando e volta puxando', () => {
    expect(kind('#/', '#/registrar/abc')).toBe('push')
    expect(kind('#/registrar/abc', '#/')).toBe('pop')
    expect(kind('#/perfil', '#/exercicio/Supino')).toBe('push')
    expect(kind('#/exercicio/Supino', '#/perfil')).toBe('pop')
    expect(kind('#/dia/2026-12-01', '#/dia/2026-12-01/registrar/abc')).toBe('push')
    expect(kind('#/dia/2026-12-01/registrar/abc', '#/dia/2026-12-01')).toBe('pop')
  })

  it('anda pra frente entre sub-telas do mesmo nível', () => {
    expect(kind('#/registrar/abc', '#/registrar/def')).toBe('push')
    expect(kind('#/registrar/abc', '#/registrar/abc')).toBe(null)
  })
})
