export type Period = 'today' | 'week' | 'all'

export function RankingFootnote({ period }: { period: Period }) {
  return (
    <p className="mt-3.5 mb-0 text-xs leading-[1.45] text-muted">
      Volume = carga × repetições, somando todas as séries de todos os exercícios
      {period === 'today' ? ' do dia. O placar fecha às 23:59.' : period === 'week' ? ' de segunda a domingo.' : ' desde o começo do grupo.'}
    </p>
  )
}
