import { lastDay } from './snapshot'

/**
 * O formato provável da tela, tirado do último dia salvo (de qualquer data): sem isso o
 * skeleton chuta 3 abas, 6 pessoas e 4 exercícios, e tudo pula quando o servidor responde.
 */
export type Shape = { isAdmin: boolean; solo: boolean; people: number; group: string | null; me: string | null; exercises: number }

export function guessShape(): Shape {
  const day = lastDay()
  if (day === null) return { isAdmin: false, solo: false, people: 6, group: null, me: null, exercises: 4 }
  return {
    isAdmin: day.isAdmin,
    solo: day.group.solo === true,
    people: day.members.length,
    group: day.group.name,
    me: day.members.find((member) => member.isMe)?.nickname ?? null,
    exercises: day.exercises.length > 0 ? day.exercises.length : 4,
  }
}
