import type { FunctionReturnType } from 'convex/server'
import type { api } from '../../convex/_generated/api'
import { count, formatKg, shortDate } from './date'
import { recapBars, shortKg, type RecapPeriod } from './recap'
import {
  CHALK,
  DISPLAY,
  INK,
  LAYOUT,
  LIME,
  LINE_STRONG,
  MUTED,
  SANS,
  SHARE_SIZES,
  SURFACE,
  SURFACE_2,
  drawFooter,
  drawHeader,
  drawLabel,
  fit,
  fitSize,
  font,
  roundRect,
  rowsBottom,
  tracked,
  type ShareFormat,
} from './shareCard'

export type Recap = NonNullable<FunctionReturnType<typeof api.recap.get>>

export type RecapTile = { label: string; value: string; detail: string; highlight: boolean }

export type RecapCard = {
  meta: string
  title: string
  volume: string
  sub: string
  tiles: RecapTile[]
  note: string
}

export function recapCard(recap: Recap, period: RecapPeriod): RecapCard {
  const top = recap.members[0]
  const favorite: RecapTile = {
    label: 'EXERCÍCIO FAVORITO',
    value: recap.favorite?.name ?? '—',
    detail: recap.favorite === null ? 'nenhum ainda' : `em ${count(recap.favorite.days, 'treino', 'treinos')}`,
    highlight: false,
  }
  const heaviest: RecapTile = {
    label: 'MAIOR CARGA',
    value: recap.heaviest === null ? '—' : `${formatKg(recap.heaviest.kg)} KG × ${recap.heaviest.reps}`,
    detail: recap.heaviest?.name ?? 'nada registrado',
    highlight: false,
  }
  const records: RecapTile = {
    label: 'RECORDES BATIDOS',
    value: `${recap.records}`,
    detail: recap.records === 0 ? 'fica pro próximo' : `em ${count(recap.recordExercises, 'exercício', 'exercícios')}`,
    highlight: recap.records > 0,
  }
  const last: RecapTile = recap.solo
    ? {
        label: 'MELHOR DIA',
        value: recap.bestDay === null ? '—' : shortKg(recap.bestDay.volume).toUpperCase(),
        detail: recap.bestDay === null ? 'nenhum ainda' : shortDate(recap.bestDay.date),
        highlight: false,
      }
    : {
        label: 'QUEM MAIS TREINOU',
        value: top === undefined || top.days === 0 ? '—' : top.nickname,
        detail: top === undefined || top.days === 0 ? 'ninguém ainda' : `${count(top.days, 'treino', 'treinos')}${top.isMe ? ' · fui eu' : ''}`,
        highlight: top?.isMe === true && top.days > 0,
      }

  return {
    meta: `RETROSPECTIVA · ${recap.groupName}`,
    title: period.title,
    volume: shortKg(recap.volume).toUpperCase(),
    sub:
      recap.solo || recap.volumePosition === null
        ? `em ${count(recap.days, 'treino', 'treinos')}`
        : `em ${count(recap.days, 'treino', 'treinos')} · ${recap.volumePosition}º do grupo em volume`,
    tiles: [favorite, heaviest, records, last],
    note: recap.solo ? `Média de ${shortKg(Math.round(recap.volume / Math.max(recap.days, 1)))} por treino` : `O grupo levantou ${shortKg(recap.groupVolume)} ${period.phrase}`,
  }
}

function drawTile(ctx: CanvasRenderingContext2D, tile: RecapTile, x: number, y: number, w: number, h: number, big: boolean) {
  roundRect(ctx, x, y, w, h, big ? 32 : 26)
  ctx.fillStyle = SURFACE
  ctx.fill()
  const pad = big ? 32 : 28
  const inner = w - pad * 2
  ctx.font = font(600, big ? 25 : 21, SANS)
  ctx.fillStyle = MUTED
  ctx.letterSpacing = '2px'
  const label = fit(ctx, tile.label, inner)
  ctx.letterSpacing = '0px'
  tracked(ctx, label, x + pad, y + h * 0.27, 2)

  const size = big ? 78 : 64
  ctx.font = font(700, size, DISPLAY)
  const fitted = Math.max(fitSize(ctx.measureText(tile.value).width, size, inner), Math.round(size * 0.62))
  ctx.font = font(700, fitted, DISPLAY)
  ctx.fillStyle = tile.highlight ? LIME : CHALK
  ctx.fillText(fit(ctx, tile.value, inner), x + pad, y + h * 0.62)

  ctx.font = font(400, big ? 28 : 24, SANS)
  ctx.fillStyle = MUTED
  ctx.fillText(fit(ctx, tile.detail, inner), x + pad, y + h * 0.82)
}

function drawBars(ctx: CanvasRenderingContext2D, period: RecapPeriod, recap: Recap, top: number, format: ShareFormat) {
  const { width } = SHARE_SIZES[format]
  const L = LAYOUT[format]
  const inner = width - L.pad * 2
  const bars = recapBars(period, recap.timeline)
  const y = drawLabel(ctx, period.kind === 'year' ? 'VOLUME POR MÊS' : 'VOLUME POR DIA', top, format)
  const labelH = 44
  const bottom = rowsBottom(format) - labelH
  const height = bottom - y - 8
  if (height < 60) return
  const gap = period.kind === 'year' ? 14 : 6
  const barW = (inner - gap * (bars.length - 1)) / bars.length
  const tallest = Math.max(...bars.map((bar) => bar.volume), 1)
  ctx.font = font(600, 24, SANS)
  bars.forEach((bar, i) => {
    const x = L.pad + i * (barW + gap)
    const h = bar.volume > 0 ? Math.max(10, (bar.volume / tallest) * height) : 4
    roundRect(ctx, x, bottom - h, barW, h, Math.min(8, barW / 2))
    ctx.fillStyle = bar.volume <= 0 ? SURFACE_2 : bar.volume === tallest ? LIME : LINE_STRONG
    ctx.fill()
    if (bar.label !== '') {
      ctx.fillStyle = MUTED
      tracked(ctx, bar.label, x + barW / 2, bottom + labelH - 8, 0, 'center')
    }
  })
}

export function drawRecapCard(ctx: CanvasRenderingContext2D, recap: Recap, period: RecapPeriod, format: ShareFormat) {
  const card = recapCard(recap, period)
  const { width } = SHARE_SIZES[format]
  const L = LAYOUT[format]
  const big = format === 'story'
  const inner = width - L.pad * 2
  let y = drawHeader(ctx, card.meta, format, card.title) + (big ? 44 : 30)

  const heroH = big ? 296 : 220
  const heroPad = big ? 44 : 36
  roundRect(ctx, L.pad, y, inner, heroH, big ? 40 : 32)
  ctx.fillStyle = LIME
  ctx.fill()
  ctx.fillStyle = INK
  ctx.font = font(600, big ? 28 : 23, SANS)
  tracked(ctx, 'VOLUME TOTAL', L.pad + heroPad, y + (big ? 70 : 54), 2)
  const numberSize = big ? 156 : 112
  ctx.font = font(700, numberSize, DISPLAY)
  ctx.font = font(700, fitSize(ctx.measureText(card.volume).width, numberSize, inner - heroPad * 2), DISPLAY)
  ctx.fillText(card.volume, L.pad + heroPad - 4, y + (big ? 204 : 150))
  ctx.font = font(500, big ? 32 : 26, SANS)
  ctx.fillText(fit(ctx, card.sub, inner - heroPad * 2), L.pad + heroPad, y + (big ? 262 : 196))
  y += heroH + (big ? 24 : 20)

  const gap = big ? 20 : 16
  const tileW = (inner - gap) / 2
  const tileH = big ? 236 : Math.floor((rowsBottom(format) - y - gap) / 2)
  card.tiles.forEach((tile, i) => {
    drawTile(ctx, tile, L.pad + (i % 2) * (tileW + gap), y + Math.floor(i / 2) * (tileH + gap), tileW, tileH, big)
  })
  y += tileH * 2 + gap

  if (big) drawBars(ctx, period, recap, y + 40, format)
  drawFooter(ctx, card.note, format)
}
