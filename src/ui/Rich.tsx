import { useEffect, useMemo, useRef } from 'react'
import { parseMediaSrc, type ImageAlign } from '../domain/imageMd'
import { mediaUrl } from '../domain/media'
import { renderMarkdown } from './markdown'

type Extra = Map<string, { mime: string; data: Uint8Array }>
export type ImagePatch = { w?: number | null; a?: ImageAlign | 'inline' | null }

interface Props {
  text: string
  media?: Extra
  className?: string
  /** Si défini, les images affichent une poignée de redimensionnement et des boutons d'alignement. */
  onImageChange?: (index: number, patch: ImagePatch) => void
}

const ALIGN_BUTTONS: [string, ImagePatch, string][] = [
  ['◧', { a: 'left' }, 'À gauche : le texte passe à droite'],
  ['▣', { a: 'center' }, 'Centrée'],
  ['◨', { a: 'right' }, 'À droite : le texte passe à gauche'],
  ['▭', { a: 'inline' }, 'Dans le texte'],
  ['⤢', { w: null }, 'Taille d\'origine'],
]

/** Affiche du Markdown + LaTeX ; résout les images locales `media:<hash>` (taille et alignement compris). */
export function Rich({ text, media, className = '', onImageChange }: Props) {
  const html = useMemo(() => renderMarkdown(text), [text])
  const ref = useRef<HTMLDivElement>(null)
  const cb = useRef(onImageChange)
  cb.current = onImageChange
  const editable = !!onImageChange

  useEffect(() => {
    const root = ref.current
    if (!root) return
    let alive = true
    const imgs = [...root.querySelectorAll<HTMLImageElement>('img[data-src^="media:"]')]
    imgs.forEach((img, index) => {
      const p = parseMediaSrc(img.getAttribute('data-src') ?? '')
      if (!p.hash) return
      let box: HTMLElement = img
      if (editable) {
        const wrap = document.createElement('span')
        wrap.className = `img-wrap${p.a ? ` img-${p.a}` : ''}`
        if (p.w) wrap.style.width = `${p.w}px`
        img.replaceWith(wrap)
        wrap.appendChild(img)
        const handle = document.createElement('span')
        handle.className = 'img-handle'
        handle.title = 'Glisser pour redimensionner'
        handle.addEventListener('pointerdown', (e) => {
          e.preventDefault(); e.stopPropagation()
          try { handle.setPointerCapture(e.pointerId) } catch { /* pointeur synthétique : sans importance */ }
          const startX = e.clientX
          const startW = wrap.getBoundingClientRect().width
          const maxW = root.clientWidth
          const move = (ev: PointerEvent) => { wrap.style.width = `${Math.max(48, Math.min(maxW, startW + ev.clientX - startX))}px` }
          const up = () => {
            handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up)
            cb.current?.(index, { w: Math.round(wrap.getBoundingClientRect().width) })
          }
          handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up)
        })
        const bar = document.createElement('span')
        bar.className = 'img-bar'
        for (const [label, patch, title] of ALIGN_BUTTONS) {
          const b = document.createElement('button')
          b.type = 'button'; b.textContent = label; b.title = title
          b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); cb.current?.(index, patch) })
          bar.appendChild(b)
        }
        wrap.append(bar, handle)
        box = wrap
      } else {
        if (p.a) img.classList.add(`img-${p.a}`)
        if (p.w) { img.style.width = `${p.w}px`; img.style.maxWidth = '100%' }
      }
      void box
      mediaUrl(p.hash, media).then((url) => {
        if (!alive) return
        if (url) img.src = url
        else { img.alt = img.alt || 'Image manquante'; img.classList.add('missing') }
      })
    })
    return () => { alive = false }
  }, [html, media, editable])

  return <div ref={ref} className={`rich ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
}

/** Titre d'une ligne (Markdown en ligne, formules comprises). */
export function InlineMd({ text }: { text: string }) {
  const html = useMemo(() => renderMarkdown(text).replace(/^\s*<p>([\s\S]*?)<\/p>\s*$/, '$1').replace(/<\/?(?:h\d|ul|ol|li|blockquote)[^>]*>/g, ''), [text])
  return <span className="inline-md" dangerouslySetInnerHTML={{ __html: html }} />
}
