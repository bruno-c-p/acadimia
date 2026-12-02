import { formatKg, longDate } from './date'
import { dayStandings, exerciseStandings, exercisesDone, mySets, type Day } from './score'

export type ShareFormat = 'square' | 'story'
/** My workout, or the whole group's ranking of the day. */
export type ShareKind = 'workout' | 'ranking'

export const SHARE_SIZES: Record<ShareFormat, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
}

// Same palette and type as index.css, so the image looks like the app.
const INK = '#0f100d'
const SURFACE = '#1a1c17'
const SURFACE_2 = '#24271f'
const LINE_STRONG = '#4a4f40'
const CHALK = '#f3f1e7'
const MUTED = '#a3a698'
const LIME = '#c6f135'
const WARN = '#ff9a62'
const DISPLAY = "'Barlow Condensed', 'Inter', sans-serif"
const SANS = "'Inter', system-ui, sans-serif"

type ExerciseLine = { name: string; detail: string; volume: number; position: number | null; done: boolean }
type RankLine = { nickname: string; isMe: boolean; volume: number; position: number | null; exercisesDone: number }

/** What the image shows: my day, as of now. */
export type ShareSummary = {
  dateLabel: string
  groupName: string
  position: number | null
  volume: number
  memberCount: number
  headline: string
  trained: number
  exercises: ExerciseLine[]
  ranking: RankLine[]
}

export function summarize(day: Day, date: string): ShareSummary {
  const standings = dayStandings(day)
  const me = standings.find((member) => member.isMe)
  const leader = standings[0]
  const exercises = day.exercises.map((exercise) => {
    const sets = mySets(day, exercise.exerciseId)
    const mine = exerciseStandings(day, exercise.exerciseId).find((member) => member.isMe)
    const same = sets.length > 0 && sets.every((set) => set.kg === sets[0].kg && set.reps === sets[0].reps)
    const detail =
      sets.length === 0
        ? `${exercise.sets} séries · não feito`
        : same
          ? `${sets.length} × ${formatKg(sets[0].kg)} kg × ${sets[0].reps}`
          : `${sets.length} ${sets.length === 1 ? 'série' : 'séries'}`
    return { name: exercise.name, detail, volume: mine?.volume ?? 0, position: sets.length > 0 ? (mine?.position ?? null) : null, done: sets.length > 0 }
  })
  const done = exercisesDone(day)
  const ranking = standings.map((member) => ({
    nickname: member.nickname,
    isMe: member.isMe,
    volume: member.volume,
    position: member.position,
    exercisesDone: done.get(member.userId) ?? 0,
  }))
  const left = exercises.filter((exercise) => !exercise.done).length
  const headline =
    me?.position == null
      ? 'Ainda não registrei nada hoje.'
      : leader.isMe
        ? left === 0
          ? 'Fechei o treino liderando o dia.'
          : 'Liderando o dia.'
        : `${leader.nickname} lidera com ${formatKg(leader.volume)} kg.`

  return {
    dateLabel: longDate(date),
    groupName: day.group.name,
    position: me?.position ?? null,
    volume: me?.volume ?? 0,
    memberCount: standings.length,
    headline,
    trained: standings.filter((member) => member.volume > 0).length,
    exercises,
    ranking,
  }
}

function font(weight: number, size: number, family: string): string {
  return `${weight} ${size}px ${family}`
}

/** Cuts text with an ellipsis so it fits `max` px in the current font. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

function tracked(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: 'left' | 'right' = 'left') {
  ctx.letterSpacing = `${spacing}px`
  ctx.textAlign = align
  ctx.fillText(text, x, y)
  ctx.letterSpacing = '0px'
  ctx.textAlign = 'left'
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** Layout knobs per format. Stories keep content inside Instagram's safe area. */
const LAYOUT = {
  square: { pad: 72, top: 76, title: 104, hero: 216, heroNumber: 184, heroVolume: 64, rowH: 92, rowGap: 12, rowsTop: 22, footer: 1080 - 64 },
  story: { pad: 80, top: 250, title: 150, hero: 340, heroNumber: 290, heroVolume: 88, rowH: 118, rowGap: 16, rowsTop: 40, footer: 1920 - 250 },
}

/** Background, wordmark, date and group, and the big title. Returns the y below the title. */
function drawHeader(ctx: CanvasRenderingContext2D, summary: ShareSummary, format: ShareFormat, title: string): number {
  const { width, height } = SHARE_SIZES[format]
  const L = LAYOUT[format]
  const big = format === 'story'
  const inner = width - L.pad * 2
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = INK
  ctx.fillRect(0, 0, width, height)

  let y = L.top
  const eyebrow = big ? 34 : 28
  ctx.font = font(700, eyebrow + 8, DISPLAY)
  ctx.fillStyle = LIME
  tracked(ctx, 'ACADIMIA', L.pad, y + eyebrow, 3)
  ctx.font = font(600, eyebrow, SANS)
  ctx.fillStyle = MUTED
  const meta = `${summary.dateLabel} · ${summary.groupName}`.toUpperCase()
  ctx.letterSpacing = '2px'
  const metaText = fit(ctx, meta, inner - 260)
  ctx.letterSpacing = '0px'
  tracked(ctx, metaText, width - L.pad, y + eyebrow, 2, 'right')

  y += eyebrow + 24 + L.title * 0.82
  ctx.font = font(700, L.title, DISPLAY)
  ctx.fillStyle = CHALK
  ctx.fillText(title, L.pad - 4, y)
  return y
}

function drawFooter(ctx: CanvasRenderingContext2D, summary: ShareSummary, format: ShareFormat) {
  const { width } = SHARE_SIZES[format]
  const L = LAYOUT[format]
  const footerSize = format === 'story' ? 30 : 24
  ctx.font = font(500, footerSize, SANS)
  ctx.fillStyle = MUTED
  ctx.fillText(`${summary.trained} de ${summary.memberCount} já ${summary.trained === 1 ? 'treinou' : 'treinaram'} hoje`, L.pad, L.footer)
  ctx.font = font(700, footerSize + 6, DISPLAY)
  ctx.fillStyle = LIME
  tracked(ctx, 'VOLUME = CARGA × REPS', width - L.pad, L.footer, 1, 'right')
}

export function drawShareCard(ctx: CanvasRenderingContext2D, summary: ShareSummary, format: ShareFormat) {
  const { width } = SHARE_SIZES[format]
  const L = LAYOUT[format]
  const big = format === 'story'
  const inner = width - L.pad * 2
  let y = drawHeader(ctx, summary, format, 'TREINO DO DIA')

  // Hero: position and volume on lime, like the Today card.
  y += big ? 48 : 32
  roundRect(ctx, L.pad, y, inner, L.hero, big ? 40 : 32)
  ctx.fillStyle = LIME
  ctx.fill()
  ctx.fillStyle = INK
  ctx.font = font(700, L.heroNumber, DISPLAY)
  const positionText = summary.position !== null ? `${summary.position}º` : '–'
  const heroPad = big ? 44 : 36
  const numberBaseline = y + L.hero / 2 + L.heroNumber * 0.34
  ctx.fillText(positionText, L.pad + heroPad, numberBaseline)
  const textX = L.pad + heroPad + Math.max(ctx.measureText(positionText).width, L.heroNumber * 0.55) + (big ? 40 : 32)
  const textW = L.pad + inner - heroPad - textX
  ctx.font = font(700, L.heroVolume, DISPLAY)
  const volumeText = summary.position !== null ? `${formatKg(summary.volume)} KG` : 'NADA AINDA'
  const midY = y + L.hero / 2
  ctx.fillText(fit(ctx, volumeText, textW), textX, midY - (big ? 8 : 4))
  ctx.font = font(600, big ? 34 : 27, SANS)
  const sub = summary.position !== null ? `de volume · ${summary.position}º de ${summary.memberCount}` : `${summary.memberCount} no grupo`
  ctx.fillText(fit(ctx, sub, textW), textX, midY + (big ? 44 : 36))
  ctx.font = font(500, big ? 30 : 24, SANS)
  ctx.fillText(fit(ctx, summary.headline, textW), textX, midY + (big ? 92 : 74))

  // Exercises, as many as fit above the footer.
  y += L.hero + L.rowsTop
  const label = big ? 28 : 23
  ctx.font = font(600, label, SANS)
  ctx.fillStyle = MUTED
  const done = summary.exercises.filter((exercise) => exercise.done).length
  tracked(ctx, `${summary.exercises.length} ${summary.exercises.length === 1 ? 'EXERCÍCIO' : 'EXERCÍCIOS'} · ${done} ${done === 1 ? 'FEITO' : 'FEITOS'}`, L.pad, y + label, 2)
  y += label + (big ? 24 : 16)

  const footerSize = big ? 30 : 24
  const bottom = L.footer - footerSize - (big ? 40 : 28)
  const room = Math.floor((bottom - y + L.rowGap) / (L.rowH + L.rowGap))
  const overflow = summary.exercises.length > room
  const shown = summary.exercises.slice(0, overflow ? Math.max(room - 1, 0) : room)

  for (const exercise of shown) {
    drawRow(ctx, exercise, L.pad, y, inner, L.rowH, big)
    y += L.rowH + L.rowGap
  }
  if (overflow) {
    const rest = summary.exercises.length - shown.length
    roundRect(ctx, L.pad, y, inner, L.rowH, big ? 28 : 24)
    ctx.fillStyle = SURFACE
    ctx.fill()
    ctx.font = font(600, big ? 32 : 26, SANS)
    ctx.fillStyle = MUTED
    ctx.textAlign = 'center'
    ctx.fillText(`+ ${rest} ${rest === 1 ? 'exercício' : 'exercícios'}`, width / 2, y + L.rowH / 2 + (big ? 11 : 9))
    ctx.textAlign = 'left'
  }
  if (summary.exercises.length === 0) {
    ctx.font = font(500, big ? 34 : 28, SANS)
    ctx.fillStyle = MUTED
    ctx.fillText('O treino de hoje ainda não foi publicado.', L.pad, y + 40)
  }

  drawFooter(ctx, summary, format)
}

/** The group's ranking of the day: everyone's volume, me highlighted, a bar against the leader. */
export function drawRankingCard(ctx: CanvasRenderingContext2D, summary: ShareSummary, format: ShareFormat) {
  const { width } = SHARE_SIZES[format]
  const L = LAYOUT[format]
  const big = format === 'story'
  const inner = width - L.pad * 2
  let y = drawHeader(ctx, summary, format, 'RANKING DO DIA')

  y += big ? 56 : 36
  const label = big ? 28 : 23
  ctx.font = font(600, label, SANS)
  ctx.fillStyle = MUTED
  tracked(ctx, `${summary.memberCount} ${summary.memberCount === 1 ? 'PESSOA' : 'PESSOAS'} · VOLUME TOTAL DO DIA`, L.pad, y + label, 2)
  y += label + (big ? 24 : 16)

  const rowH = big ? 120 : 84
  const gap = big ? 14 : 10
  const footerSize = big ? 30 : 24
  const bottom = L.footer - footerSize - (big ? 40 : 28)
  const room = Math.max(Math.floor((bottom - y + gap) / (rowH + gap)), 1)
  const leader = Math.max(...summary.ranking.map((member) => member.volume), 0)

  // When not everyone fits, keep the top and make sure my row is still there.
  let rows = summary.ranking
  let hidden = 0
  if (rows.length > room) {
    const myIndex = rows.findIndex((member) => member.isMe)
    const keep = room - 1
    const top = rows.slice(0, myIndex >= keep ? keep - 1 : keep)
    rows = myIndex >= keep ? [...top, rows[myIndex]] : top
    hidden = summary.ranking.length - rows.length
  }

  for (const member of rows) {
    drawRankRow(ctx, member, L.pad, y, inner, rowH, big, leader)
    y += rowH + gap
  }
  if (hidden > 0) {
    ctx.font = font(600, big ? 30 : 24, SANS)
    ctx.fillStyle = MUTED
    ctx.textAlign = 'center'
    ctx.fillText(`+ ${hidden} ${hidden === 1 ? 'pessoa' : 'pessoas'}`, width / 2, y + (big ? 34 : 26))
    ctx.textAlign = 'left'
  }

  drawFooter(ctx, summary, format)
}

function drawRankRow(ctx: CanvasRenderingContext2D, member: RankLine, x: number, y: number, w: number, h: number, big: boolean, leader: number) {
  const trained = member.position !== null
  const fg = member.isMe ? INK : CHALK
  const sub = member.isMe ? INK : MUTED
  roundRect(ctx, x, y, w, h, big ? 26 : 20)
  ctx.fillStyle = member.isMe ? LIME : SURFACE
  ctx.fill()

  // Bar against the leader's volume, along the bottom of the row.
  if (trained && leader > 0) {
    ctx.save()
    roundRect(ctx, x, y, w, h, big ? 26 : 20)
    ctx.clip()
    ctx.fillStyle = member.isMe ? 'rgba(15, 16, 13, 0.25)' : member.position === 1 ? LIME : LINE_STRONG
    ctx.fillRect(x, y + h - (big ? 8 : 6), (w * member.volume) / leader, big ? 8 : 6)
    ctx.restore()
  }

  const pad = big ? 30 : 24
  ctx.font = font(700, big ? 60 : 44, DISPLAY)
  ctx.fillStyle = trained ? fg : member.isMe ? INK : MUTED
  const positionText = trained ? `${member.position}º` : '–'
  ctx.fillText(positionText, x + pad, y + h / 2 + (big ? 21 : 15))
  const nameX = x + pad + (big ? 96 : 72)

  ctx.font = font(700, big ? 56 : 42, DISPLAY)
  ctx.textAlign = 'right'
  ctx.fillStyle = trained ? fg : sub
  const volume = trained ? `${formatKg(member.volume)} kg` : '—'
  ctx.fillText(volume, x + w - pad, y + h / 2 + (big ? 19 : 14))
  const volumeW = ctx.measureText(volume).width
  ctx.textAlign = 'left'

  const textW = x + w - pad - volumeW - (big ? 28 : 20) - nameX
  ctx.font = font(600, big ? 38 : 29, SANS)
  ctx.fillStyle = fg
  ctx.fillText(fit(ctx, member.isMe ? `${member.nickname} (eu)` : member.nickname, textW), nameX, y + h / 2 - (big ? 4 : 3))
  ctx.font = font(400, big ? 27 : 21, SANS)
  ctx.fillStyle = sub
  const detail = trained ? `${member.exercisesDone} ${member.exercisesDone === 1 ? 'exercício' : 'exercícios'}` : 'ainda não treinou'
  ctx.fillText(fit(ctx, detail, textW), nameX, y + h / 2 + (big ? 32 : 25))
}

function drawRow(ctx: CanvasRenderingContext2D, exercise: ExerciseLine, x: number, y: number, w: number, h: number, big: boolean) {
  const radius = big ? 28 : 24
  roundRect(ctx, x, y, w, h, radius)
  if (exercise.done) {
    ctx.fillStyle = SURFACE
    ctx.fill()
  } else {
    ctx.fillStyle = SURFACE
    ctx.fill()
    ctx.setLineDash([10, 8])
    ctx.lineWidth = 2
    ctx.strokeStyle = LINE_STRONG
    ctx.stroke()
    ctx.setLineDash([])
  }

  // Position badge.
  const pad = big ? 22 : 18
  const badge = h - pad * 2
  roundRect(ctx, x + pad, y + pad, badge, badge, big ? 18 : 14)
  if (!exercise.done) {
    ctx.lineWidth = 2
    ctx.strokeStyle = LINE_STRONG
    ctx.stroke()
  } else {
    ctx.fillStyle = exercise.position === 1 ? LIME : SURFACE_2
    ctx.fill()
  }
  ctx.font = font(700, big ? 46 : 38, DISPLAY)
  ctx.fillStyle = !exercise.done ? MUTED : exercise.position === 1 ? INK : CHALK
  ctx.textAlign = 'center'
  ctx.fillText(exercise.done && exercise.position !== null ? `${exercise.position}º` : '–', x + pad + badge / 2, y + h / 2 + (big ? 16 : 13))
  ctx.textAlign = 'left'

  // Volume on the right, name and detail in between.
  const right = x + w - (big ? 30 : 24)
  ctx.font = font(700, big ? 52 : 44, DISPLAY)
  ctx.fillStyle = exercise.done ? CHALK : MUTED
  const volume = exercise.done ? `${formatKg(exercise.volume)} kg` : '—'
  ctx.textAlign = 'right'
  ctx.fillText(volume, right, y + h / 2 + (big ? 18 : 15))
  ctx.textAlign = 'left'
  const volumeW = ctx.measureText(volume).width

  const textX = x + pad + badge + (big ? 24 : 20)
  const textW = right - volumeW - (big ? 28 : 22) - textX
  ctx.font = font(600, big ? 36 : 30, SANS)
  ctx.fillStyle = CHALK
  ctx.fillText(fit(ctx, exercise.name, textW), textX, y + h / 2 - (big ? 4 : 3))
  ctx.font = font(400, big ? 27 : 23, SANS)
  ctx.fillStyle = exercise.done ? MUTED : WARN
  ctx.fillText(fit(ctx, exercise.detail, textW), textX, y + h / 2 + (big ? 34 : 28))
}

/** Renders the card to a PNG. Waits for the app fonts so the canvas doesn't fall back. */
export async function renderShareImage(summary: ShareSummary, format: ShareFormat, kind: ShareKind = 'workout'): Promise<Blob> {
  await Promise.all([
    document.fonts.load(font(700, 40, DISPLAY)),
    document.fonts.load(font(400, 20, SANS)),
    document.fonts.load(font(500, 20, SANS)),
    document.fonts.load(font(600, 20, SANS)),
  ])
  const { width, height } = SHARE_SIZES[format]
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('CANVAS_UNAVAILABLE')
  if (kind === 'ranking') drawRankingCard(ctx, summary, format)
  else drawShareCard(ctx, summary, format)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob === null ? reject(new Error('CANVAS_EXPORT_FAILED')) : resolve(blob)), 'image/png')
  })
}

export type ShareResult = 'shared' | 'downloaded' | 'cancelled'

/**
 * Opens the phone's share sheet with the image, or downloads it where the
 * browser can't share files (most desktops). Call it straight from a tap.
 */
export async function shareImage(blob: Blob, fileName: string): Promise<ShareResult> {
  const file = new File([blob], fileName, { type: 'image/png' })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Meu treino no Acadimia' })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // NotAllowedError and friends: fall through to the download.
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
