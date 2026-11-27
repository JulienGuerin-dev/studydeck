import { useEffect, useRef, useState } from 'react'
import type { Card } from '../db/types'
import { deleteCard, duplicateCard, moveCard, reorderCard, shiftCard, updateCard } from '../domain/folders'
import { setImageParams } from '../domain/imageMd'
import { cardTitle } from '../domain/title'
import type { CardStats } from '../stats/stats'
import { confirmAsk, folderAsk, toast } from './dialogs'
import { FaceEditor } from './FaceEditor'
import { plainPreview } from './markdown'
import { InlineMd, Rich } from './Rich'
import { pathOf, type Library as Lib } from './store'

export function statusOf(s?: CardStats): { label: string; cls: string } {
  if (!s) return { label: '', cls: 'tag' }
  if (s.kind === 'hobbit') return { label: 'Loisir', cls: 'tag' }
  if (s.kind === 'archive') return { label: 'Archivée', cls: 'tag ok' }
  if (s.graduated) return { label: 'Terminée', cls: 'tag ok' }
  if (!s.reviewed) return { label: 'Nouvelle', cls: 'tag' }
  if (s.difficult) return { label: `Étape ${s.level} · difficile`, cls: 'tag bad' }
  if (s.due) return { label: `À réviser · étape ${s.level}`, cls: 'tag warn' }
  return { label: `Étape ${s.level}`, cls: 'tag' }
}

interface ListProps {
  cards: Card[]
  lib: Lib
  showPath: boolean
  canReorder: boolean
  onEdit: (id: string) => void
  onView: (id: string) => void
}

const guard = async (fn: () => Promise<unknown>) => { try { await fn() } catch (e) { toast((e as Error).message, 'err') } }

async function askMove(c: Card) {
  const r = await folderAsk({ title: 'Déplacer la carte', initial: c.folderId, okLabel: 'Déplacer' })
  if (r?.id) await guard(() => moveCard(c.id, r.id!))
}
async function askDelete(c: Card) {
  if (await confirmAsk({ title: 'Supprimer la carte ?', message: `« ${plainPreview(c.front, 80)} »`, danger: true, okLabel: 'Supprimer' })) await deleteCard(c.id)
}

/** Les cartes d'un même dossier sont voisines dans la liste : on peut monter/descendre tant qu'on reste dans ce dossier. */
const canMove = (cards: Card[], i: number, dir: -1 | 1) => cards[i + dir]?.folderId === cards[i].folderId

/* ------------------------------ Liste compacte ------------------------------ */

export function CompactList({ cards, lib, showPath, canReorder, onEdit, onView }: ListProps) {
  const [limit, setLimit] = useState(100)
  const [drag, setDrag] = useState<string | null>(null)
  const [over, setOver] = useState<{ id: string; where: 'before' | 'after' } | null>(null)
  if (!cards.length) return <p className="muted pad">Aucune carte à afficher.</p>
  const reset = () => { setDrag(null); setOver(null) }

  return (
    <>
      {canReorder && cards.length > 1 && <p className="muted small">Glissez une carte (ou utilisez ▲ ▼) pour la placer parmi les cartes de son dossier : c'est l'ordre de la révision chronologique.</p>}
      <ul className="cards">
        {cards.slice(0, limit).map((c, i) => {
          const st = statusOf(lib.stats.cards.get(c.id))
          const o = over?.id === c.id ? ` drop-${over.where}` : ''
          return (
            <li key={c.id} className={`card-row${o}${drag === c.id ? ' dragging' : ''}`} draggable={canReorder}
              onDragStart={(e) => { setDrag(c.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id) }}
              onDragOver={(e) => {
                if (!drag || drag === c.id) return
                e.preventDefault()
                const r = e.currentTarget.getBoundingClientRect()
                setOver({ id: c.id, where: e.clientY < r.top + r.height / 2 ? 'before' : 'after' })
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (drag && over) void guard(() => reorderCard(drag, over.id, over.where))
                reset()
              }}
              onDragEnd={reset}>
              {canReorder && <span className="grip" aria-hidden title="Glisser pour déplacer">⋮⋮</span>}
              <button className="card-main" onClick={() => onView(c.id)} title={plainPreview(c.back, 160)}>
                <span className="card-front"><InlineMd text={cardTitle(c.front)} /></span>
                {showPath && <span className="card-path">{pathOf(lib, c.folderId)}</span>}
              </button>
              <span className={st.cls}>{st.label}</span>
              <div className="row-actions">
                {canReorder && <>
                  <button className="small" aria-label="Monter" disabled={!canMove(cards, i, -1)} onClick={() => guard(() => shiftCard(c.id, -1))}>▲</button>
                  <button className="small" aria-label="Descendre" disabled={!canMove(cards, i, 1)} onClick={() => guard(() => shiftCard(c.id, 1))}>▼</button>
                </>}
                <button className="small" onClick={() => onEdit(c.id)}>Modifier</button>
                <button className="small" onClick={() => askMove(c)}>Déplacer</button>
                <button className="small" onClick={() => guard(async () => { await duplicateCard(c.id); toast('Carte dupliquée') })}>Dupliquer</button>
                <button className="small danger-outline" onClick={() => askDelete(c)}>Supprimer</button>
              </div>
            </li>
          )
        })}
      </ul>
      {cards.length > limit && <button onClick={() => setLimit(limit + 100)}>Afficher plus ({cards.length - limit})</button>}
    </>
  )
}

/* ------------------------------ Défilement : édition en direct ------------------------------ */

/** Rend son contenu seulement quand il approche de l'écran (les formules sont coûteuses sur de grands dossiers). */
function Lazy({ children, height = 220 }: { children: React.ReactNode; height?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect() } }, { rootMargin: '700px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return <div ref={ref} style={seen ? undefined : { minHeight: height }}>{seen ? children : null}</div>
}

/**
 * Une face de carte modifiable directement : un clic sur le texte l'ouvre en édition (aucun bouton « Modifier »),
 * enregistrement automatique pendant la frappe, validation en cliquant ailleurs, Échap ou Ctrl+Entrée.
 */
function LiveFace({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const box = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const last = useRef(value)

  useEffect(() => { if (!editing) { setDraft(value); last.current = value } }, [value, editing])

  const save = async (v: string) => {
    if (v === last.current || !v.trim()) return
    setState('saving')
    try { await onSave(v); last.current = v; setState('saved') } catch (e) { toast((e as Error).message, 'err'); setState('idle') }
  }
  const change = (v: string) => {
    setDraft(v)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void save(v), 800)
  }
  const commit = (v = draft) => { clearTimeout(timer.current); void save(v); setEditing(false) }
  const draftRef = useRef(draft); draftRef.current = draft
  useEffect(() => () => clearTimeout(timer.current), [])

  // Clic en dehors de la face : on valide (le sélecteur de fichier d'image ne déclenche pas ce cas)
  useEffect(() => {
    if (!editing) return
    const h = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) commit(draftRef.current) }
    document.addEventListener('pointerdown', h)
    return () => document.removeEventListener('pointerdown', h)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing])

  const imageChange = (i: number, patch: Parameters<typeof setImageParams>[2]) => { const v = setImageParams(editing ? draft : value, i, patch); setDraft(v); void save(v) }

  return (
    <div className={`live-face ${editing ? 'editing' : ''}`} ref={box}>
      <div className="face-label">{label}{state === 'saving' && <span className="saving"> · enregistrement…</span>}{state === 'saved' && !editing && <span className="saved"> · enregistré ✓</span>}</div>
      {editing ? (
        <FaceEditor value={draft} onChange={change} autoFocus minHeight={110}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); commit() } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); commit() } }} />
      ) : (
        <div className="live-view" role="textbox" tabIndex={0} aria-label={`${label} : cliquer pour modifier`}
          onClick={(e) => { if (!(e.target as HTMLElement).closest('.img-wrap, a')) setEditing(true) }}
          onKeyDown={(e) => { if (e.key === 'Enter') setEditing(true) }}>
          <Rich text={value} onImageChange={imageChange} />
        </div>
      )}
    </div>
  )
}

function ScrollCard({ card, index, lib, cards, i, canReorder, showPath }: { card: Card; index: number; lib: Lib; cards: Card[]; i: number; canReorder: boolean; showPath: boolean }) {
  const st = statusOf(lib.stats.cards.get(card.id))
  return (
    <article className="scroll-card">
      <header>
        <span className="sc-num">{index}</span>
        <strong className="sc-title"><InlineMd text={cardTitle(card.front)} /></strong>
        <span className={st.cls}>{st.label}</span>
        <span className="grow" />
        {canReorder && <>
          <button className="small" aria-label="Monter" disabled={!canMove(cards, i, -1)} onClick={() => guard(() => shiftCard(card.id, -1))}>▲</button>
          <button className="small" aria-label="Descendre" disabled={!canMove(cards, i, 1)} onClick={() => guard(() => shiftCard(card.id, 1))}>▼</button>
        </>}
        <button className="small" onClick={() => askMove(card)}>Déplacer</button>
        <button className="small" onClick={() => guard(async () => { await duplicateCard(card.id); toast('Carte dupliquée') })}>Dupliquer</button>
        <button className="small danger-outline" onClick={() => askDelete(card)}>Supprimer</button>
      </header>
      <Lazy>
        <div className="sc-faces">
          <LiveFace label="Recto" value={card.front} onSave={(v) => updateCard(card.id, { front: v })} />
          <LiveFace label="Verso" value={card.back} onSave={(v) => updateCard(card.id, { back: v })} />
        </div>
      </Lazy>
      {showPath && <div className="card-path">{pathOf(lib, card.folderId)}</div>}
    </article>
  )
}

export function ScrollList({ cards, lib, showPath, canReorder }: Omit<ListProps, 'onEdit' | 'onView'>) {
  const [limit, setLimit] = useState(20)
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setLimit((l) => l + 20) }, { rootMargin: '600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [cards.length, limit])
  if (!cards.length) return <p className="muted pad">Aucune carte à afficher.</p>
  return (
    <div className="scroll-list">
      <p className="muted small">Cliquez sur le recto ou le verso d'une carte pour le modifier directement : l'enregistrement est automatique. Tirez le coin d'une image pour la redimensionner.</p>
      {cards.slice(0, limit).map((c, i) => <ScrollCard key={c.id} card={c} index={i + 1} lib={lib} cards={cards} i={i} canReorder={canReorder} showPath={showPath} />)}
      {cards.length > limit && <div ref={sentinel} className="muted pad">Chargement… ({limit}/{cards.length})</div>}
    </div>
  )
}
