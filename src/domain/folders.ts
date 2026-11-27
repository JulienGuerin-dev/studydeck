import { db, deviceId, monotonicNow, now, uuid } from '../db/db'
import type { Card, Folder } from '../db/types'
import { compareFolders, sortCards } from './order'

const live = <T extends { deletedAt: number | null }>(x: T) => x.deletedAt === null

export async function listFolders(): Promise<Folder[]> {
  return (await db.folders.toArray()).filter(live)
}

export async function createFolder(name: string, parentId: string | null): Promise<Folder> {
  const clean = name.trim()
  if (!clean) throw new Error('Le nom ne peut pas être vide.')
  if (parentId) {
    const p = await db.folders.get(parentId)
    if (!p || p.deletedAt !== null) throw new Error('Le dossier parent est introuvable.')
  }
  const t = now()
  const f: Folder = {
    id: uuid(), parentId, name: clean, createdAt: t, updatedAt: t, deletedAt: null, rev: 1, deviceId: await deviceId(),
  }
  await db.folders.add(f)
  return f
}

export async function renameFolder(id: string, name: string) {
  const clean = name.trim()
  if (!clean) throw new Error('Le nom ne peut pas être vide.')
  const f = await db.folders.get(id)
  if (!f || f.deletedAt !== null) throw new Error('Dossier introuvable.')
  await db.folders.put({ ...f, name: clean, updatedAt: now(), rev: f.rev + 1, deviceId: await deviceId() })
}

/** Identifiants du dossier et de tous ses descendants (non supprimés). */
export async function descendantIds(id: string): Promise<string[]> {
  const all = await listFolders()
  const children = new Map<string, string[]>()
  for (const f of all) {
    if (f.parentId) children.set(f.parentId, [...(children.get(f.parentId) ?? []), f.id])
  }
  const out: string[] = []
  const stack = [id]
  const seen = new Set<string>()
  while (stack.length) {
    const cur = stack.pop()!
    if (seen.has(cur)) continue
    seen.add(cur)
    out.push(cur)
    for (const c of children.get(cur) ?? []) stack.push(c)
  }
  return out
}

export async function moveFolder(id: string, newParentId: string | null) {
  const f = await db.folders.get(id)
  if (!f || f.deletedAt !== null) throw new Error('Dossier introuvable.')
  if (newParentId === f.parentId) return
  if (newParentId) {
    const p = await db.folders.get(newParentId)
    if (!p || p.deletedAt !== null) throw new Error('Destination introuvable.')
    const desc = await descendantIds(id)
    if (desc.includes(newParentId)) throw new Error('Impossible de déplacer un dossier dans lui-même ou dans l\'un de ses sous-dossiers.')
  }
  await db.folders.put({ ...f, parentId: newParentId, updatedAt: now(), rev: f.rev + 1, deviceId: await deviceId() })
}

export async function countInside(id: string): Promise<{ folders: number; cards: number }> {
  const ids = await descendantIds(id)
  const set = new Set(ids)
  const cards = (await db.cards.toArray()).filter((c) => live(c) && set.has(c.folderId)).length
  return { folders: ids.length - 1, cards }
}

/** Suppression logique en cascade (sous-dossiers et cartes), dans une seule transaction. */
export async function deleteFolder(id: string): Promise<{ folders: number; cards: number }> {
  const ids = new Set(await descendantIds(id))
  const dev = await deviceId()
  const t = now()
  let cards = 0
  await db.transaction('rw', db.folders, db.cards, async () => {
    for (const fid of ids) {
      const f = await db.folders.get(fid)
      if (f && f.deletedAt === null) await db.folders.put({ ...f, deletedAt: t, updatedAt: t, rev: f.rev + 1, deviceId: dev })
    }
    const cs = (await db.cards.toArray()).filter((c) => live(c) && ids.has(c.folderId))
    for (const c of cs) {
      await db.cards.put({ ...c, deletedAt: t, updatedAt: t, rev: c.rev + 1, deviceId: dev })
      cards++
    }
  })
  return { folders: ids.size - 1, cards }
}

/** Chemin lisible « Mathématiques / Analyse / Suites ». */
export function folderPath(id: string | null, folders: Folder[]): string {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const parts: string[] = []
  let cur = id ? byId.get(id) : undefined
  let guard = 0
  while (cur && guard++ < 200) {
    parts.unshift(cur.name)
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return parts.join(' / ')
}

export function subjectOf(id: string, folders: Folder[]): Folder | undefined {
  const byId = new Map(folders.map((f) => [f.id, f]))
  let cur = byId.get(id)
  let guard = 0
  while (cur?.parentId && guard++ < 200) cur = byId.get(cur.parentId)
  return cur
}

/* ---------------- Cartes ---------------- */

export async function listCards(): Promise<Card[]> {
  return (await db.cards.toArray()).filter(live)
}

export async function createCard(folderId: string, front: string, back: string): Promise<Card> {
  const f = await db.folders.get(folderId)
  if (!f || f.deletedAt !== null) throw new Error('Le dossier de destination est introuvable.')
  const t = monotonicNow()
  const c: Card = {
    id: uuid(), folderId, front, back, createdAt: t, updatedAt: t, deletedAt: null, rev: 1, deviceId: await deviceId(),
  }
  await db.cards.add(c)
  return c
}

export async function updateCard(id: string, patch: { front?: string; back?: string }) {
  const c = await db.cards.get(id)
  if (!c || c.deletedAt !== null) throw new Error('Carte introuvable.')
  await db.cards.put({
    ...c,
    front: patch.front ?? c.front,
    back: patch.back ?? c.back,
    updatedAt: now(),
    rev: c.rev + 1,
    deviceId: await deviceId(),
  })
}

export async function moveCard(id: string, folderId: string) {
  const c = await db.cards.get(id)
  const f = await db.folders.get(folderId)
  if (!c || c.deletedAt !== null) throw new Error('Carte introuvable.')
  if (!f || f.deletedAt !== null) throw new Error('Destination introuvable.')
  if (c.folderId === folderId) return
  await db.cards.put({ ...c, folderId, updatedAt: now(), rev: c.rev + 1, deviceId: await deviceId() })
}

export async function deleteCard(id: string) {
  const c = await db.cards.get(id)
  if (!c || c.deletedAt !== null) return
  const t = now()
  await db.cards.put({ ...c, deletedAt: t, updatedAt: t, rev: c.rev + 1, deviceId: await deviceId() })
}

export async function duplicateCard(id: string): Promise<Card> {
  const c = await db.cards.get(id)
  if (!c || c.deletedAt !== null) throw new Error('Carte introuvable.')
  return createCard(c.folderId, c.front, c.back)
}

/* ---------------- Réorganisation ---------------- */

/** Attribue des positions régulières (1000, 2000, …) : ne modifie que les cartes dont la position change. */
async function renumberCards(order: Card[]) {
  const dev = await deviceId()
  const t = now()
  for (const [i, c] of order.entries()) {
    const pos = (i + 1) * 1000
    if (c.pos !== pos) await db.cards.put({ ...c, pos, updatedAt: t, rev: c.rev + 1, deviceId: dev })
  }
}

/**
 * Place une carte avant ou après une autre carte du MÊME dossier. Une seule carte est modifiée (position fractionnaire
 * entre ses voisines), ce qui limite les conflits de synchronisation ; si l'espace devient trop petit, le dossier est renuméroté.
 */
export async function reorderCard(cardId: string, targetId: string, where: 'before' | 'after') {
  if (cardId === targetId) return
  const c = await db.cards.get(cardId)
  const t = await db.cards.get(targetId)
  if (!c || !t || c.deletedAt !== null || t.deletedAt !== null) throw new Error('Carte introuvable.')
  if (c.folderId !== t.folderId) throw new Error('Les cartes se réorganisent à l\'intérieur d\'un même dossier (utilisez « Déplacer » pour changer de dossier).')
  const sibs = sortCards((await db.cards.where('folderId').equals(c.folderId).toArray()).filter((x) => x.deletedAt === null))
  const rest = sibs.filter((x) => x.id !== cardId)
  const idx = rest.findIndex((x) => x.id === targetId)
  const at = where === 'before' ? idx : idx + 1
  const prev = rest[at - 1]
  const next = rest[at]
  const key = (x: Card) => x.pos ?? x.createdAt
  let pos: number
  if (prev && next) pos = (key(prev) + key(next)) / 2
  else if (prev) pos = key(prev) + 1000
  else pos = key(next) - 1000
  const tooClose = (prev && Math.abs(pos - key(prev)) < 0.01) || (next && Math.abs(pos - key(next)) < 0.01)
  await db.transaction('rw', db.cards, db.meta, async () => {
    if (tooClose) {
      rest.splice(at, 0, c)
      await renumberCards(rest)
    } else {
      await db.cards.put({ ...c, pos, updatedAt: now(), rev: c.rev + 1, deviceId: await deviceId() })
    }
  })
}

/** Monte (-1) ou descend (+1) une carte d'un cran dans son dossier. Retourne false si elle est déjà au bout. */
export async function shiftCard(cardId: string, dir: -1 | 1): Promise<boolean> {
  const c = await db.cards.get(cardId)
  if (!c || c.deletedAt !== null) throw new Error('Carte introuvable.')
  const sibs = sortCards((await db.cards.where('folderId').equals(c.folderId).toArray()).filter((x) => x.deletedAt === null))
  const i = sibs.findIndex((x) => x.id === cardId)
  const target = sibs[i + dir]
  if (!target) return false
  await reorderCard(cardId, target.id, dir < 0 ? 'before' : 'after')
  return true
}

/** Monte (-1) ou descend (+1) un dossier parmi ses frères (ordre de la hiérarchie, donc de la révision chronologique). */
export async function shiftFolder(folderId: string, dir: -1 | 1): Promise<boolean> {
  const f = await db.folders.get(folderId)
  if (!f || f.deletedAt !== null) throw new Error('Dossier introuvable.')
  const all = (await db.folders.toArray()).filter((x) => x.deletedAt === null)
  const ids = new Set(all.map((x) => x.id))
  const sibs = all.filter((x) => (x.parentId && ids.has(x.parentId) ? x.parentId : null) === (f.parentId && ids.has(f.parentId) ? f.parentId : null)).sort(compareFolders)
  const i = sibs.findIndex((x) => x.id === folderId)
  if (!sibs[i + dir]) return false
  ;[sibs[i], sibs[i + dir]] = [sibs[i + dir], sibs[i]]
  const dev = await deviceId()
  const t = now()
  await db.transaction('rw', db.folders, db.meta, async () => {
    for (const [k, x] of sibs.entries()) {
      const pos = (k + 1) * 1000
      if (x.pos !== pos) await db.folders.put({ ...x, pos, updatedAt: t, rev: x.rev + 1, deviceId: dev })
    }
  })
  return true
}
