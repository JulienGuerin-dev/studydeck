// Titre d'une carte (affiché dans la bibliothèque) :
//  - « ## Mon titre » en première ligne, suivi de la question → le titre est cette ligne ;
//  - sinon, la première phrase du recto, jusqu'au premier « . » (fin de phrase), tabulation ou retour à la ligne.

export function splitTitle(front: string): { title: string | null; body: string } {
  const m = (front ?? '').replace(/^\uFEFF/, '').match(/^\s*#{1,6}[ \t]+([^\n]+?)[ \t]*(?:\n([\s\S]*))?$/)
  if (!m) return { title: null, body: front ?? '' }
  return { title: m[1], body: (m[2] ?? '').replace(/^\n+/, '') }
}

/** Recto affiché pendant la révision : le titre n'y apparaît pas (il ne sert qu'à se repérer dans la bibliothèque). */
export function reviewFront(front: string): string {
  const { title, body } = splitTitle(front)
  return title !== null && body.trim() ? body : front
}

export function cardTitle(front: string, max = 120): string {
  const { title } = splitTitle(front)
  if (title) return clip(title, max)
  let text = (front ?? '').replace(/^\s+/, '').replace(/^(?:[-*+]|\d+[.)])[ \t]+/, '')
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/^\s+/, '')
  let end = text.length
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '$') { // formule : on saute jusqu'au « $ » fermant
      const close = text.indexOf('$', i + 1)
      if (close > 0 && !text.slice(i, close).includes('\n')) { i = close; continue }
    }
    if (ch === '\n' || ch === '\t') { end = i; break }
    if (ch === '.') {
      const next = text[i + 1]
      if (next === undefined || /\s/.test(next)) { end = i; break }
    }
  }
  const t = text.slice(0, end).trim()
  return t ? clip(t, max) : '(image)'
}

function clip(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s
}
