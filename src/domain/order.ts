// Ordre « chronologique » de la bibliothèque : les cartes d'un dossier (dans l'ordre choisi), puis ses sous-dossiers
// dans leur ordre, récursivement. C'est l'ordre d'affichage de la bibliothèque ET de la révision chronologique.

import type { Card, Folder } from '../db/types'

export const cardKey = (c: Card): number => c.pos ?? c.createdAt

export const compareCards = (a: Card, b: Card): number =>
  cardKey(a) - cardKey(b) || a.createdAt - b.createdAt || a.id.localeCompare(b.id)

export const compareFolders = (a: Folder, b: Folder): number => {
  const pa = a.pos ?? Infinity
  const pb = b.pos ?? Infinity
  if (pa !== pb) return pa < pb ? -1 : 1
  return a.name.localeCompare(b.name, 'fr', { numeric: true }) || a.id.localeCompare(b.id)
}

export const sortCards = (cards: Card[]): Card[] => [...cards].sort(compareCards)

/** Identifiants des cartes vivantes de `scope` (null = toute la bibliothèque) dans l'ordre de la hiérarchie. */
export function orderedCardIds(folders: Folder[], cards: Card[], scope: string | null): string[] {
  const liveFolders = folders.filter((f) => f.deletedAt === null)
  const ids = new Set(liveFolders.map((f) => f.id))
  const kids = new Map<string | null, Folder[]>()
  for (const f of liveFolders) {
    const p = f.parentId && ids.has(f.parentId) ? f.parentId : null
    kids.set(p, [...(kids.get(p) ?? []), f])
  }
  for (const list of kids.values()) list.sort(compareFolders)
  const byFolder = new Map<string, Card[]>()
  for (const c of cards) {
    if (c.deletedAt !== null) continue
    byFolder.set(c.folderId, [...(byFolder.get(c.folderId) ?? []), c])
  }
  const out: string[] = []
  const seen = new Set<string>()
  const walk = (id: string, depth: number) => {
    if (seen.has(id) || depth > 100) return
    seen.add(id)
    for (const c of sortCards(byFolder.get(id) ?? [])) out.push(c.id)
    for (const f of kids.get(id) ?? []) walk(f.id, depth + 1)
  }
  if (scope === null) for (const r of kids.get(null) ?? []) walk(r.id, 0)
  else walk(scope, 0)
  return out
}
