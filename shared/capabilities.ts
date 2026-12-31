import { anthropicModels } from './anthropic'
import { paidApi } from './models'
import type { Provider, Status } from './api'
import { apiModel, local, type Level } from './models'

export const tiers = ['low', 'medium', 'high'] as const
export type Access = 'subscription' | 'local' | 'api'
export const connections: Record<Access, { name: string; enabled: boolean }> = {
  subscription: { name: 'Abo', enabled: true },
  local: { name: 'Lokal', enabled: true },
  api: { name: 'API-Schlüssel', enabled: false },
}
export const reportsUsd = (p: Provider) => p === 'claude'

export function capabilities(p: Provider, status: Status, model = '') {
  const offline = local(p)
  const selected = status.models?.find((m) => m.name === model)
  const access: Access = paidApi(p) ? 'api' : offline ? 'local' : 'subscription'
  const available =
    status.ready &&
    (access === 'api' || connections[access].enabled) &&
    (paidApi(p)
      ? p === 'compatible'
        ? !!selected
        : p === 'anthropic'
          ? anthropicModels.includes(model)
          : !!apiModel(model)
      : offline
        ? !!selected
        : !model || status.customModel !== false)
  const levels: Level[] = !available
    ? []
    : offline
      ? (selected?.levels ?? [])
      : (status.effortLevels ?? (status.effort ? [...tiers] : []))
  return {
    access,
    available,
    levels,
    login: access === 'api' ? 'key' : offline ? 'none' : status.ready ? 'verified' : 'unconfirmed',
    models: offline ? 'discovery' : status.customModel === false ? 'default' : 'manual',
    streaming: p !== 'compatible' && status.ready,
    abort: status.ready,
    nativeSession: false,
    resume: 'context',
    tokens: status.ready,
    usd: status.ready && reportsUsd(p),
  } as const
}
