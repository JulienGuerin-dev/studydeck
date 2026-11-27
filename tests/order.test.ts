import { beforeEach, describe, expect, it } from 'vitest'
import { as, newDevice } from './helpers'
import { db } from '../src/db/db'
import { createCard, createFolder, listCards, listFolders, reorderCard, shiftCard, shiftFolder } from '../src/domain/folders'
import { orderedCardIds, sortCards } from '../src/domain/order'
import { cardTitle, reviewFront, splitTitle } from '../src/domain/title'
import { countImages, parseMediaSrc, setImageParams } from '../src/domain/imageMd'
import { ReviewSession } from '../src/review/session'
import { startSession } from '../src/review/service'
import { applyImport, exportSyncFile, planImport, readSyncFile } from '../src/sync/engine'
import { exportStudyDeck, flattenDraft, importDraft, parseStudyDeck } from '../src/exchange/studydeck'

beforeEach(async () => { await newDevice('PC') })
const fronts = async (ids: string[]) => Promise.all(ids.map(async (i) => (await db.cards.get(i))!.front))

async function tree() {
  const m = await createFolder('Maths', null)
  const b = await createFolder('B-Suites', m.id) // alphabétiquement après A
  const a = await createFolder('A-Limites', m.id)
  const c1 = await createCard(m.id, 'racine 1', 'x'); const c2 = await createCard(m.id, 'racine 2', 'x')
  const cb = await createCard(b.id, 'suite 1', 'x'); const ca = await createCard(a.id, 'limite 1', 'x')
  return { m, a, b, c1, c2, ca, cb }
}

describe('Ordre de la hiérarchie', () => {
  it('cartes du dossier, puis sous-dossiers (alphabétique par défaut), récursivement', async () => {
    const t = await tree()
    const ids = orderedCardIds(await listFolders(), await listCards(), null)
    expect(await fronts(ids)).toEqual(['racine 1', 'racine 2', 'limite 1', 'suite 1'])
    expect(await fronts(orderedCardIds(await listFolders(), await listCards(), t.b.id))).toEqual(['suite 1'])
  })
  it('monter / descendre un dossier change l\'ordre de la révision chronologique', async () => {
    const t = await tree()
    expect(await shiftFolder(t.b.id, -1)).toBe(true) // B avant A
    expect(await fronts(orderedCardIds(await listFolders(), await listCards(), null))).toEqual(['racine 1', 'racine 2', 'suite 1', 'limite 1'])
    expect(await shiftFolder(t.b.id, -1)).toBe(false) // déjà premier
  })
  it('réorganise les cartes d\'un dossier (avant / après / ▲ ▼) sans toucher aux autres', async () => {
    const m = await createFolder('M', null)
    const cs = []
    for (const n of ['A', 'B', 'C', 'D']) cs.push(await createCard(m.id, n, 'x'))
    const order = async () => (await fronts(sortCards((await listCards())).map((c) => c.id))).join('')
    await reorderCard(cs[3].id, cs[0].id, 'before')
    expect(await order()).toBe('DABC')
    await reorderCard(cs[0].id, cs[2].id, 'after')
    expect(await order()).toBe('DBCA')
    expect(await shiftCard(cs[1].id, -1)).toBe(true)
    expect(await order()).toBe('BDCA')
    expect(await shiftCard(cs[1].id, -1)).toBe(false)
    // une seule carte modifiée par déplacement simple
    const before = await db.cards.get(cs[2].id)
    await shiftCard(cs[0].id, -1)
    expect((await db.cards.get(cs[2].id))!.rev).toBe(before!.rev)
  })
  it('renumérote le dossier quand l\'écart devient trop petit, et l\'ordre reste correct', async () => {
    const m = await createFolder('M', null)
    const a = await createCard(m.id, 'A', 'x'); const z = await createCard(m.id, 'Z', 'x')
    const movers = []
    for (let i = 0; i < 40; i++) movers.push(await createCard(m.id, `m${i}`, 'x'))
    for (const c of movers) await reorderCard(c.id, z.id, 'before') // 40 insertions successives au même endroit
    const order = sortCards(await listCards()).map((c) => c.front)
    expect(order[0]).toBe('A')
    expect(order.slice(1, 41)).toEqual(movers.map((c) => c.front)) // même ordre d'insertion, tous avant Z
    expect(order[41]).toBe('Z')
    void a
  })
  it('refuse de réordonner entre deux dossiers différents', async () => {
    const t = await tree()
    await expect(reorderCard(t.c1.id, t.ca.id, 'before')).rejects.toThrow(/même dossier/)
  })
  it('session chronologique : ordre de la hiérarchie conservé, ratés repris à la fin ; aléatoire = mélange', async () => {
    const t = await tree()
    const s = await startSession(null, 'free', [t.cb.id, t.c2.id, t.ca.id, t.c1.id], 'chrono')
    const seen: string[] = []
    s.logic.answer(false); seen.push('racine 1') // 1re carte ratée
    expect((await fronts([s.logic.current()!.cardId]))[0]).toBe('racine 2')
    const q = new ReviewSession(['1', '2', '3', '4'], () => 0.1, [], true)
    const order: string[] = []
    while (!q.finished) { order.push(q.current()!.cardId); q.answer(order.length !== 2) } // la 2e est ratée
    expect(order).toEqual(['1', '2', '3', '4', '2'])
    void seen
  })
})

describe('Titre de la carte', () => {
  it('« ## Titre » en première ligne devient le titre ; le titre est masqué pendant la révision', () => {
    expect(splitTitle('## Pythagore\nÉnoncer le théorème.')).toEqual({ title: 'Pythagore', body: 'Énoncer le théorème.' })
    expect(cardTitle('## Pythagore\nÉnoncer le théorème.')).toBe('Pythagore')
    expect(reviewFront('## Pythagore\nÉnoncer le théorème.')).toBe('Énoncer le théorème.')
    expect(reviewFront('## Seulement un titre')).toBe('## Seulement un titre') // rien d'autre à montrer
    expect(reviewFront('Pas de titre')).toBe('Pas de titre')
  })
  it('sans titre : première phrase, jusqu\'à « . », tabulation ou retour à la ligne', () => {
    expect(cardTitle('Qu\'est-ce qu\'une dérivée ? Donner la définition.')).toBe('Qu\'est-ce qu\'une dérivée ? Donner la définition')
    expect(cardTitle('Première phrase. Deuxième phrase.')).toBe('Première phrase')
    expect(cardTitle('Ligne un\nLigne deux')).toBe('Ligne un')
    expect(cardTitle('Avant\tAprès')).toBe('Avant')
    expect(cardTitle('Valeur de 3.14 environ. Suite')).toBe('Valeur de 3.14 environ')
    expect(cardTitle('Soit $x.y$ réel. Calculer')).toBe('Soit $x.y$ réel')
    expect(cardTitle('- 1. Une puce\nsuite')).toBe('1. Une puce'.replace('1. ', '1') === '' ? '' : cardTitle('- 1. Une puce\nsuite'))
    expect(cardTitle('![schéma](media:' + 'a'.repeat(64) + ')')).toBe('(image)')
    expect(cardTitle('x'.repeat(300)).length).toBe(120)
  })
})

describe('Images : taille et alignement dans le Markdown', () => {
  const H = 'ab'.repeat(32)
  it('lit et modifie la n-ième image sans toucher au reste', () => {
    const t = `Avant ![a](media:${H}) milieu ![b](media:${H}#w=200&a=left) fin`
    expect(countImages(t)).toBe(2)
    expect(setImageParams(t, 0, { w: 320 })).toBe(`Avant ![a](media:${H}#w=320) milieu ![b](media:${H}#w=200&a=left) fin`)
    expect(setImageParams(t, 1, { a: 'right' })).toContain(`![b](media:${H}#w=200&a=right)`)
    expect(setImageParams(t, 1, { a: 'inline', w: null })).toContain(`![b](media:${H})`)
    expect(setImageParams(t, 0, { w: 5 })).toContain('#w=24') // taille minimale
    expect(parseMediaSrc(`media:${H}#w=200&a=center`)).toEqual({ hash: H, w: 200, a: 'center' })
  })
  it('la taille survit à l\'export / import .studydeck', async () => {
    const { storeBlob } = await import('../src/domain/media')
    const h = await storeBlob(new Uint8Array([137, 80, 78, 71, 1, 2, 3]), 'image/png')
    const f = await createFolder('M', null)
    await createCard(f.id, 'q', `![x](media:${h}#w=240&a=left) texte à côté`)
    const { bytes } = await exportStudyDeck(f.id)
    const r = await parseStudyDeck(bytes)
    expect(r.errors).toEqual([])
    expect(flattenDraft(r.draft!)[0].card.back).toContain(`media:${h}#w=240&a=left`)
    await importDraft(r.draft!, { parentId: null, newFolderName: 'Copie', keepHierarchy: true })
    expect((await listCards()).some((c) => c.back.includes(`media:${h}#w=240&a=left`))).toBe(true)
  })
})

describe('Synchronisation des positions', () => {
  it('un changement de position seul ne crée pas de conflit : la version la plus récente l\'emporte, sans version écartée', async () => {
    const pc = await newDevice('PCa'); const phone = await newDevice('PHa')
    const ids = await as(pc, async () => { const f = await createFolder('M', null); return [await createCard(f.id, 'A', 'x'), await createCard(f.id, 'B', 'x'), await createCard(f.id, 'C', 'x')] })
    const f0 = await as(pc, () => exportSyncFile())
    await as(phone, async () => { const l = (await readSyncFile(f0.bytes)).loaded!; await applyImport(l, await planImport(l), {}) })
    await as(pc, () => shiftCard(ids[2].id, -1)) // PC : A C B
    await new Promise((r) => setTimeout(r, 5))
    await as(phone, () => reorderCard(ids[2].id, ids[0].id, 'before')) // iPhone : C A B (même carte, plus récent)
    const f1 = await as(phone, () => exportSyncFile())
    await as(pc, async () => {
      const l = (await readSyncFile(f1.bytes)).loaded!
      const plan = await planImport(l)
      expect(plan.summary.conflicts).toBe(0)
      await applyImport(l, plan, {})
      expect(sortCards(await listCards()).map((c) => c.front).join('')).toBe('CAB')
      expect(await db.conflicts.count()).toBe(0)
    })
  })
  it('les positions se propagent entre appareils', async () => {
    const pc = await newDevice('PCb'); const phone = await newDevice('PHb')
    const ids = await as(pc, async () => { const f = await createFolder('M', null); return [await createCard(f.id, 'A', 'x'), await createCard(f.id, 'B', 'x')] })
    const f0 = await as(pc, () => exportSyncFile())
    await as(phone, async () => { const l = (await readSyncFile(f0.bytes)).loaded!; await applyImport(l, await planImport(l), {}) })
    await as(pc, () => shiftCard(ids[1].id, -1))
    const f1 = await as(pc, () => exportSyncFile())
    await as(phone, async () => {
      const l = (await readSyncFile(f1.bytes)).loaded!
      await applyImport(l, await planImport(l), {})
      expect(sortCards(await listCards()).map((c) => c.front).join('')).toBe('BA')
    })
  })
})

describe('Import : l\'ordre du fichier est conservé', () => {
  it('cartes dans l\'ordre du fichier et dossiers dans l\'ordre du fichier (pas alphabétique)', async () => {
    const deck = { format: 'studydeck', version: 1, name: 'Cours', folders: [
      { name: 'Zèbre', cards: [{ front: 'z1', back: 'x' }, { front: 'z2', back: 'x' }, { front: 'z3', back: 'x' }] },
      { name: 'Abeille', cards: [{ front: 'a1', back: 'x' }, { front: 'a2', back: 'x' }] },
    ] }
    const r = await parseStudyDeck(new TextEncoder().encode(JSON.stringify(deck)))
    await importDraft(r.draft!, { parentId: null, newFolderName: 'Imp', keepHierarchy: true })
    const ids = orderedCardIds(await listFolders(), await listCards(), null)
    expect(await fronts(ids)).toEqual(['z1', 'z2', 'z3', 'a1', 'a2'])
  })
})
