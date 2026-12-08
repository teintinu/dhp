export type ItemStatus = 'por-fazer' | 'prototipado' | 'aprovado'

export function statusOf(exists: boolean, approved: boolean): ItemStatus {
  if (approved) return 'aprovado'
  return exists ? 'prototipado' : 'por-fazer'
}

export function statusLabel(status: ItemStatus): string {
  return status === 'aprovado' ? 'aprovado' : status === 'prototipado' ? 'prototipado' : 'por fazer'
}
