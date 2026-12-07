/**
 * Reads the workout export of Hevy (Perfil > Configurações > Exportar e
 * importar dados > Exportar treinos): a CSV with one row per set.
 * Columns used: title, start_time, exercise_title, set_index, set_type,
 * weight_kg (or weight_lbs), reps. Everything else is ignored.
 */

export type ImportSet = { kg: number; reps: number }
export type ImportExercise = { name: string; sets: ImportSet[] }
export type ImportDay = { date: string; exercises: ImportExercise[] }

export type HevyImport = {
  days: ImportDay[]
  /** Hevy workouts read; more than days when two fell on the same day. */
  workouts: number
  sets: number
  skipped: { warmup: number; noWeight: number; extra: number }
}

/** Sets an exercise can have in a workout here (see workouts.ts). */
const MAX_SETS = 10
const LB_TO_KG = 0.45359237

/** Splits CSV text into rows of fields, with quotes and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (char === '"') quoted = false
      else field += char
    } else if (char === '"') quoted = true
    else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += char
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((value) => value.trim() !== ''))
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, abr: 4, may: 5, mai: 5, jun: 6, jul: 7,
  aug: 8, ago: 8, sep: 9, set: 9, oct: 10, out: 10, nov: 11, dec: 12, dez: 12,
}

/** "4 Dec 2026, 07:47" (or an ISO date) as 2026-12-04, the day the workout started where it was logged. */
export function hevyDate(value: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const match = /^(\d{1,2})\s+([A-Za-zçÇ]{3})[a-zç.]*\s+(\d{4})/.exec(value.trim())
  if (!match) return null
  const month = MONTHS[match[2].toLowerCase()]
  if (month === undefined) return null
  return `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`
}

/** Hevy's exercise names (English) in the words of a Brazilian gym. Names not listed stay as they are. */
export const EXERCISE_NAMES: Record<string, string> = {
  '21s Bicep Curl': 'Rosca 21',
  'Arnold Press (Dumbbell)': 'Desenvolvimento Arnold (halteres)',
  'Bench Press (Barbell)': 'Supino reto (barra)',
  'Bench Press (Dumbbell)': 'Supino reto (halteres)',
  'Bench Press (Smith Machine)': 'Supino reto (Smith)',
  'Bench Press - Close Grip (Barbell)': 'Supino pegada fechada (barra)',
  'Bench Press - Wide Grip (Barbell)': 'Supino reto pegada aberta (barra)',
  'Bent Over Row (Barbell)': 'Remada curvada (barra)',
  'Bent Over Row (Dumbbell)': 'Remada curvada (halteres)',
  'Bicep Curl (Barbell)': 'Rosca direta (barra)',
  'Bicep Curl (Cable)': 'Rosca direta (polia)',
  'Bicep Curl (Dumbbell)': 'Rosca direta (halteres)',
  'Bicep Curl (Machine)': 'Rosca direta (máquina)',
  'Bulgarian Split Squat': 'Agachamento búlgaro',
  'Butterfly (Pec Deck)': 'Voador (peck deck)',
  'Cable Fly Crossovers': 'Crossover',
  'Calf Press (Machine)': 'Panturrilha no leg press',
  'Chest Dip': 'Paralelas',
  'Chest Fly (Band)': 'Crucifixo (elástico)',
  'Chest Fly (Dumbbell)': 'Crucifixo (halteres)',
  'Chest Fly (Machine)': 'Crucifixo (máquina)',
  'Chest Press (Machine)': 'Supino (máquina)',
  'Chin Up': 'Barra fixa supinada',
  'Concentration Curl': 'Rosca concentrada',
  'Crunch': 'Abdominal',
  'Deadlift (Barbell)': 'Levantamento terra',
  'Decline Bench Press (Barbell)': 'Supino declinado (barra)',
  'Decline Bench Press (Dumbbell)': 'Supino declinado (halteres)',
  'Dumbbell Row': 'Remada unilateral (halter)',
  'Face Pull': 'Face pull',
  'Front Raise (Barbell)': 'Elevação frontal (barra)',
  'Front Raise (Cable)': 'Elevação frontal (polia)',
  'Front Raise (Dumbbell)': 'Elevação frontal (halteres)',
  'Front Squat': 'Agachamento frontal',
  'Glute Kickback (Machine)': 'Glúteo coice (máquina)',
  'Goblet Squat': 'Agachamento goblet',
  'Hack Squat (Machine)': 'Hack',
  'Hammer Curl (Cable)': 'Rosca martelo (polia)',
  'Hammer Curl (Dumbbell)': 'Rosca martelo (halteres)',
  'Hip Abduction (Machine)': 'Cadeira abdutora',
  'Hip Adduction (Machine)': 'Cadeira adutora',
  'Hip Thrust (Barbell)': 'Elevação pélvica (barra)',
  'Hip Thrust (Machine)': 'Elevação pélvica (máquina)',
  'Incline Bench Press (Barbell)': 'Supino inclinado (barra)',
  'Incline Bench Press (Dumbbell)': 'Supino inclinado (halteres)',
  'Incline Bench Press (Smith Machine)': 'Supino inclinado (Smith)',
  'Iso-Lateral Chest Press (Machine)': 'Supino articulado (máquina)',
  'Iso-Lateral Low Row': 'Remada baixa articulada',
  'Iso-Lateral Row (Machine)': 'Remada articulada (máquina)',
  'Lat Pulldown (Cable)': 'Puxada frontal (polia)',
  'Lat Pulldown (Machine)': 'Puxada frontal (máquina)',
  'Lat Pulldown - Close Grip (Cable)': 'Puxada triângulo (polia)',
  'Lateral Raise (Cable)': 'Elevação lateral (polia)',
  'Lateral Raise (Dumbbell)': 'Elevação lateral (halteres)',
  'Lateral Raise (Machine)': 'Elevação lateral (máquina)',
  'Leg Extension (Machine)': 'Cadeira extensora',
  'Leg Press (Machine)': 'Leg press',
  'Leg Press Horizontal (Machine)': 'Leg press horizontal',
  'Low Cable Fly Crossovers': 'Crossover polia baixa',
  'Lunge (Dumbbell)': 'Afundo (halteres)',
  'Lying Leg Curl (Machine)': 'Mesa flexora',
  'Overhead Press (Barbell)': 'Desenvolvimento (barra)',
  'Overhead Press (Dumbbell)': 'Desenvolvimento (halteres)',
  'Preacher Curl (Barbell)': 'Rosca Scott (barra)',
  'Preacher Curl (Dumbbell)': 'Rosca Scott (halteres)',
  'Preacher Curl (Machine)': 'Rosca Scott (máquina)',
  'Pull Up': 'Barra fixa',
  'Push Up': 'Flexão',
  'Rear Delt Reverse Fly (Cable)': 'Crucifixo inverso (polia)',
  'Rear Delt Reverse Fly (Dumbbell)': 'Crucifixo inverso (halteres)',
  'Rear Delt Reverse Fly (Machine)': 'Crucifixo inverso (máquina)',
  'Reverse Curl (Barbell)': 'Rosca inversa (barra)',
  'Reverse Curl (Cable)': 'Rosca inversa (polia)',
  'Reverse Curl (Dumbbell)': 'Rosca inversa (halteres)',
  'Reverse Grip Lat Pulldown (Cable)': 'Puxada supinada (polia)',
  'Romanian Deadlift (Barbell)': 'Stiff (barra)',
  'Romanian Deadlift (Dumbbell)': 'Stiff (halteres)',
  'Seated Cable Row - Bar Grip': 'Remada baixa (barra)',
  'Seated Cable Row - V Grip (Cable)': 'Remada baixa (triângulo)',
  'Seated Calf Raise': 'Panturrilha sentado',
  'Seated Dip Machine': 'Mergulho sentado (máquina)',
  'Seated Incline Curl (Dumbbell)': 'Rosca inclinada (halteres)',
  'Seated Leg Curl (Machine)': 'Cadeira flexora',
  'Seated Overhead Press (Dumbbell)': 'Desenvolvimento sentado (halteres)',
  'Seated Row (Machine)': 'Remada sentada (máquina)',
  'Shoulder Press (Dumbbell)': 'Desenvolvimento (halteres)',
  'Shoulder Press (Machine Plates)': 'Desenvolvimento (máquina)',
  'Shoulder Press (Machine)': 'Desenvolvimento (máquina)',
  'Shrug (Barbell)': 'Encolhimento (barra)',
  'Shrug (Dumbbell)': 'Encolhimento (halteres)',
  'Single Arm Curl (Cable)': 'Rosca unilateral (polia)',
  'Single Arm Tricep Extension (Dumbbell)': 'Tríceps francês unilateral',
  'Single Arm Triceps Pushdown (Cable)': 'Tríceps unilateral (polia)',
  'Skullcrusher (Barbell)': 'Tríceps testa (barra)',
  'Skullcrusher (Dumbbell)': 'Tríceps testa (halteres)',
  'Squat (Barbell)': 'Agachamento livre',
  'Squat (Smith Machine)': 'Agachamento (Smith)',
  'Standing Calf Raise (Machine)': 'Panturrilha em pé (máquina)',
  'Stiff Leg Deadlift': 'Stiff',
  'T Bar Row': 'Remada cavalinho',
  'Triceps Dip': 'Paralelas',
  'Triceps Extension (Cable)': 'Tríceps francês (polia)',
  'Triceps Extension (Dumbbell)': 'Tríceps francês (halteres)',
  'Triceps Pressdown': 'Tríceps pulley',
  'Triceps Pushdown': 'Tríceps pulley',
  'Triceps Rope Pushdown': 'Tríceps corda',
}

/** The name the exercise gets here: the translation, or Hevy's own name cut to the 40 characters a name can have. */
export function exerciseName(hevyName: string): string {
  const name = hevyName.trim().replace(/\s+/g, ' ')
  return (EXERCISE_NAMES[name] ?? name).slice(0, 40).trim()
}

/**
 * Turns the export into one day per date, oldest first. Two workouts on the
 * same day become one (a workout here is one per day); the same exercise
 * twice in a day gets its sets together. Warm-up sets, sets with no weight
 * (bodyweight, cardio, time) and sets past the 10 an exercise can hold are
 * left out and counted. Throws when the file is not a Hevy workout export.
 */
export function parseHevy(text: string): HevyImport {
  const [header, ...rows] = parseCsv(text.replace(/^﻿/, ''))
  const column = (name: string) => header?.indexOf(name) ?? -1
  const at = {
    start: column('start_time'),
    exercise: column('exercise_title'),
    setIndex: column('set_index'),
    type: column('set_type'),
    kg: column('weight_kg'),
    lbs: column('weight_lbs'),
    reps: column('reps'),
  }
  if (at.start < 0 || at.exercise < 0 || at.reps < 0 || (at.kg < 0 && at.lbs < 0)) throw new Error('NOT_HEVY')

  const skipped = { warmup: 0, noWeight: 0, extra: 0 }
  const workouts = new Set<string>()
  const byDate = new Map<string, Map<string, ImportSet[]>>()
  // Hevy lists the newest workout first: put them in the order they happened,
  // so two workouts merged into one day keep their exercises in that order.
  const when = (row: string[]) => `${hevyDate(row[at.start] ?? '')} ${(/(\d{1,2}):(\d{2})/.exec(row[at.start] ?? '') ?? ['', '00', '00']).slice(1).map((n) => n.padStart(2, '0')).join(':')}`
  const ordered = rows.map((row, index) => ({ row, index, key: when(row) })).sort((a, b) => a.key.localeCompare(b.key) || a.index - b.index)
  for (const { row } of ordered) {
    const date = hevyDate(row[at.start] ?? '')
    if (date === null) continue
    workouts.add(row[at.start])
    if ((row[at.type] ?? '').trim().toLowerCase() === 'warmup') {
      skipped.warmup++
      continue
    }
    const kgValue = at.kg >= 0 && row[at.kg] !== '' ? Number(row[at.kg]) : Number(row[at.lbs]) * LB_TO_KG
    const kg = Math.round(kgValue * 100) / 100
    const reps = Math.round(Number(row[at.reps]))
    if (!(kg > 0 && kg <= 1000) || !(reps > 0 && reps <= 999)) {
      skipped.noWeight++
      continue
    }
    const name = exerciseName(row[at.exercise] ?? '')
    if (name === '') continue
    const day = byDate.get(date) ?? new Map<string, ImportSet[]>()
    byDate.set(date, day)
    const sets = day.get(name) ?? []
    day.set(name, sets)
    if (sets.length >= MAX_SETS) skipped.extra++
    else sets.push({ kg, reps })
  }

  const days = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, exercises]) => ({ date, exercises: [...exercises.entries()].map(([name, sets]) => ({ name, sets })) }))
  return { days, workouts: workouts.size, sets: days.reduce((sum, day) => sum + day.exercises.reduce((n, e) => n + e.sets.length, 0), 0), skipped }
}
