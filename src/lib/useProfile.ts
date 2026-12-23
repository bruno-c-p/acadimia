import { useQuery } from 'convex/react'
import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { prefetch } from './convex'

const KEEP_MS = 60_000

/**
 * Perfil e Recordes leem a mesma consulta. Ela continua assinada um minuto depois de sair da tela,
 * pra ir de uma pra outra (ou corrigir um dia e voltar) sem passar pelo skeleton.
 */
export function useProfile(groupId: Id<'groups'>, today: string) {
  useEffect(() => {
    const stop = prefetch(api.profile.mine, { groupId, today })
    return () => void setTimeout(stop, KEEP_MS)
  }, [groupId, today])
  return useQuery(api.profile.mine, { groupId, today })
}
