import { useRef } from 'react'
import { setImageParams } from '../domain/imageMd'
import { imageFileToStored } from '../domain/media'
import { Rich } from './Rich'
import { toast } from './dialogs'

const TABLE = '\n| Colonne 1 | Colonne 2 | Colonne 3 |\n| --- | --- | --- |\n| a | b | c |\n| d | e | f |\n'

/**
 * Édition d'une face de carte : barre d'outils, saisie Markdown/LaTeX et aperçu en direct.
 * Les images de l'aperçu se redimensionnent à la souris et peuvent être alignées (texte à côté, au-dessus, en dessous).
 */
export function FaceEditor({ value, onChange, placeholder, autoFocus, minHeight = 130, showPreview = true, onKeyDown }: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoFocus?: boolean
  minHeight?: number
  showPreview?: boolean
  onKeyDown?: (e: React.KeyboardEvent) => void
}) {
  const ta = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)

  const edit = (fn: (v: string, s: number, e: number) => { v: string; s: number; e: number }) => {
    const el = ta.current
    const r = fn(value, el?.selectionStart ?? value.length, el?.selectionEnd ?? value.length)
    onChange(r.v)
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(r.s, r.e) })
  }
  const wrap = (before: string, after: string, placeholder: string) =>
    edit((v, s, e) => {
      const sel = v.slice(s, e) || placeholder
      return { v: v.slice(0, s) + before + sel + after + v.slice(e), s: s + before.length, e: s + before.length + sel.length }
    })
  const linePrefix = (prefix: string | ((i: number) => string)) =>
    edit((v, s, e) => {
      const start = v.lastIndexOf('\n', s - 1) + 1
      const out = v.slice(start, e).split('\n').map((l, i) => (typeof prefix === 'function' ? prefix(i) : prefix) + l).join('\n')
      return { v: v.slice(0, start) + out + v.slice(e), s: start, e: start + out.length }
    })
  const insert = (text: string) => edit((v, s, e) => ({ v: v.slice(0, s) + text + v.slice(e), s: s + text.length, e: s + text.length }))

  const addImage = async (f: File) => {
    try {
      const hash = await imageFileToStored(f)
      insert(`\n![${f.name.replace(/\.[^.]+$/, '')}](media:${hash})\n`)
    } catch (e) { toast(`Image non ajoutée : ${(e as Error).message}`, 'err') }
  }
  const onPaste = (e: React.ClipboardEvent) => {
    const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'))
    if (f) { e.preventDefault(); void addImage(f) }
  }

  const tools: [string, string, () => void][] = [
    ['Gras', 'Gras (**texte**)', () => wrap('**', '**', 'texte')],
    ['Italique', 'Italique (*texte*)', () => wrap('*', '*', 'texte')],
    ['Titre', 'Titre de section (## …)', () => linePrefix('## ')],
    ['Liste', 'Liste à puces', () => linePrefix('- ')],
    ['1. 2.', 'Liste numérotée', () => linePrefix((i) => `${i + 1}. `)],
    ['Tableau', 'Insérer un tableau', () => insert(TABLE)],
    ['Formule', 'Formule dans le texte ($…$)', () => wrap('$', '$', 'x^2')],
    ['Bloc', 'Formule centrée ($$…$$)', () => wrap('\n$$\n', '\n$$\n', '\\int_0^1 f(x)\\,dx')],
    ['Code', 'Bloc de code', () => wrap('\n```\n', '\n```\n', 'code')],
    ['Image', 'Insérer une image (ou coller avec Ctrl+V)', () => file.current?.click()],
  ]

  return (
    <div className="face-editor">
      <div className="toolbar" role="toolbar" aria-label="Mise en forme">
        {tools.map(([label, title, fn]) => <button key={label} type="button" title={title} onClick={fn}>{label}</button>)}
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void addImage(f); e.target.value = '' }} />
      </div>
      <textarea ref={ta} value={value} spellCheck={false} autoFocus={autoFocus} style={{ minHeight }} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} onPaste={onPaste} onKeyDown={onKeyDown} />
      {showPreview && (
        <>
          <div className="preview-label">Aperçu · glissez le coin d'une image pour la redimensionner, ◧ ◨ pour placer du texte à côté</div>
          <div className="preview">
            {value.trim() ? <Rich text={value} onImageChange={(i, patch) => onChange(setImageParams(value, i, patch))} /> : <span className="muted">Rien à afficher.</span>}
          </div>
        </>
      )}
    </div>
  )
}
