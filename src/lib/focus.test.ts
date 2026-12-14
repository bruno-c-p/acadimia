// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { keepFocus } from './focus'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function screen(html: string) {
  document.getElementById('root')!.innerHTML = html
}

function focused() {
  const active = document.activeElement
  return active === document.body ? 'body' : `${active?.tagName.toLowerCase()} ${active?.getAttribute('aria-label') ?? active?.textContent}`
}

beforeAll(() => {
  document.body.innerHTML = '<div id="root"></div>'
  keepFocus()
})

beforeEach(async () => {
  ;(document.activeElement as HTMLElement | null)?.blur()
  screen('')
  await settle()
})

describe('keepFocus', () => {
  test('a screen change moves focus to the new screen heading, not to the page body', async () => {
    screen('<h1 tabindex="-1">Treino do dia</h1><a href="#/registrar/1">Registrar Supino</a>')
    document.querySelector('a')!.focus()
    screen('<h1 tabindex="-1">Supino</h1><a href="#/">Voltar</a>')
    await settle()
    expect(focused()).toBe('h1 Supino')
  })

  test('the same control on the new screen keeps focus (tab bar, day arrows)', async () => {
    screen('<h1 tabindex="-1">Hoje</h1><nav><a href="#/">Hoje</a><a href="#/perfil">Perfil</a></nav>')
    document.querySelector<HTMLElement>('a[href="#/perfil"]')!.focus()
    screen('<h1 tabindex="-1">Perfil</h1><nav><a href="#/">Hoje</a><a href="#/perfil" aria-current="page">Perfil</a></nav>')
    await settle()
    expect(focused()).toBe('a Perfil')
  })

  test('when the name is ambiguous it falls back to the heading', async () => {
    screen('<h1 tabindex="-1">Hoje</h1><a href="#/registrar/1">Registrar</a>')
    document.querySelector('a')!.focus()
    screen('<h1 tabindex="-1">Outra</h1><a href="#/registrar/2">Registrar</a><a href="#/registrar/3">Registrar</a>')
    await settle()
    expect(focused()).toBe('h1 Outra')
  })

  test('a button disabled while saving gets focus back once it is enabled', async () => {
    screen('<h1 tabindex="-1">Montar</h1><button>Descer</button><button>Outro</button>')
    const button = document.querySelector('button')!
    button.focus()
    // A browser drops focus from a control that turns disabled.
    button.blur()
    button.disabled = true
    await settle()
    expect(focused()).toBe('body')
    button.disabled = false
    await settle()
    expect(focused()).toBe('button Descer')
  })

  test('does not steal focus after the person moves it away on purpose', async () => {
    screen('<h1 tabindex="-1">Perfil</h1><button>Editar</button><p>texto</p>')
    document.querySelector('button')!.focus()
    document.querySelector('button')!.blur()
    document.querySelector('p')!.textContent = 'mudou'
    document.getElementById('root')!.append(document.createElement('span'))
    await settle()
    expect(focused()).toBe('body')
  })
})
