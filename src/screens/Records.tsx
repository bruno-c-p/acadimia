import type { Id } from '../../convex/_generated/dataModel'
import { count, formatKg, shortDate } from '../lib/date'
import { exerciseHref } from '../lib/history'
import { useProfile } from '../lib/useProfile'
import { RecordListSkeleton } from './Skeletons'
import { BackLink, ErrorNote, Eyebrow, Icon, Notice, Screen, SectionLabel, Title } from '../lib/ui'

export default function Records({ groupId, group, today }: { groupId: Id<'groups'>; group: string; today: string }) {
  const profile = useProfile(groupId, today)
  const records = profile == null ? [] : [...profile.records].sort((a, b) => b.date.localeCompare(a.date) || b.kg - a.kg)

  return (
    <Screen>
      <div className="-mt-2 flex items-center justify-between">
        <BackLink href="#/perfil" label="Voltar para o perfil" />
        <Eyebrow>{group}</Eyebrow>
        <span className="w-11" />
      </div>
      <div className="mt-1">
        <Title>Recordes</Title>
      </div>

      {profile === undefined ? (
        <RecordListSkeleton />
      ) : profile === null ? (
        <ErrorNote>Você não está mais neste grupo.</ErrorNote>
      ) : records.length === 0 ? (
        <Notice>Nenhum recorde ainda. Sua melhor série de cada exercício aparece aqui depois do primeiro treino.</Notice>
      ) : (
        <>
          <div className="mt-[18px] mb-2.5 flex items-baseline justify-between">
            <SectionLabel>{count(records.length, 'exercício', 'exercícios')}</SectionLabel>
            <span className="text-xs text-muted">toque pra ver a evolução</span>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {records.map((record) => (
              <li key={record.name}>
                <a href={exerciseHref(record.name)} className="flex h-14 items-center gap-3 rounded-xl bg-surface px-3.5 text-chalk no-underline">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px] font-semibold">{record.name}</span>
                    <span className="text-xs text-muted">{shortDate(record.date)}</span>
                  </span>
                  <span className="font-display text-[22px] font-bold whitespace-nowrap">
                    {formatKg(record.kg)} kg <span className="text-muted">× {record.reps}</span>
                  </span>
                  <Icon d="M9 5l7 7-7 7" size={16} className="shrink-0 text-muted" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </Screen>
  )
}
