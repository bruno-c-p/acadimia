import { describe, expect, it } from 'vitest'
import { arrive, backTarget, navKind, parse, transitionFor } from './router'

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

const start = (hash: string) => ({ position: 0, hashes: [hash] })

describe('pilha de navegação', () => {
  it('um link novo empurra, voltar pela pilha puxa', () => {
    const a = arrive(start('#/'), '#/registrar/abc', null)
    expect(a.direction).toBe('new')
    expect(transitionFor(parse('#/'), parse('#/registrar/abc'), a.direction)).toBe('push')
    const b = arrive(a.stack, '#/', 0)
    expect(b.direction).toBe('back')
    expect(b.stack.position).toBe(0)
  })

  it('voltar entre sub-telas do mesmo nível puxa, avançar de novo empurra', () => {
    const a = arrive(start('#/registrar/abc'), '#/exercicio/Supino', null)
    const b = arrive(a.stack, '#/registrar/abc', 0)
    expect(transitionFor(parse('#/exercicio/Supino'), parse('#/registrar/abc'), b.direction)).toBe('pop')
    const c = arrive(b.stack, '#/exercicio/Supino', 1)
    expect(c.direction).toBe('forward')
    expect(transitionFor(parse('#/registrar/abc'), parse('#/exercicio/Supino'), c.direction)).toBe('push')
  })

  it('ir de A pra B e de novo pra A por link é avanço, não volta', () => {
    const a = arrive(start('#/registrar/abc'), '#/registrar/def', null)
    const b = arrive(a.stack, '#/registrar/abc', null)
    expect(b.direction).toBe('new')
    expect(b.stack.position).toBe(2)
  })

  it('voltar pra trás de abas não anima', () => {
    const a = arrive(start('#/'), '#/ranking', null)
    expect(transitionFor(parse('#/ranking'), parse('#/'), arrive(a.stack, '#/', 0).direction)).toBe(null)
  })

  it('o botão de voltar usa o histórico só quando a tela anterior é a de destino', () => {
    const fromToday = arrive(start('#/'), '#/registrar/abc', null).stack
    expect(backTarget(fromToday, '#/', false)).toBe('history')
    expect(backTarget(fromToday, '', false)).toBe('history')
    const cold = start('#/registrar/abc')
    expect(backTarget(cold, '#/', false)).toBe('replace')
    const fromLog = arrive(start('#/registrar/abc'), '#/exercicio/Supino', null).stack
    expect(backTarget(fromLog, '#/perfil', false)).toBe('replace')
    expect(backTarget(fromLog, '#/perfil', true)).toBe('history')
    expect(backTarget({ position: 1, hashes: [null, '#/registrar/abc'] }, '#/', true)).toBe('replace')
  })

  it('substituir troca a tela atual e corta o que vinha depois', () => {
    const a = arrive(start('#/'), '#/dia/2026-12-01', null)
    const b = arrive(a.stack, '#/dia/2026-12-01/registrar/abc', null)
    const c = arrive(b.stack, '#/dia/2026-12-01', null, true)
    expect(c.direction).toBe('replace')
    expect(c.stack).toEqual({ position: 2, hashes: ['#/', '#/dia/2026-12-01', '#/dia/2026-12-01'] })
    expect(transitionFor(parse('#/dia/2026-12-01/registrar/abc'), parse('#/dia/2026-12-01'), c.direction)).toBe('pop')
  })
})
