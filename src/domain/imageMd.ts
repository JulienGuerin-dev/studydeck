// Taille et alignement des images dans le Markdown : ![légende](media:<hash>#w=320&a=left)
//   w = largeur en pixels ; a = left | right | center (absent = dans le texte).

export type ImageAlign = 'left' | 'right' | 'center'
export interface ImageParams { w?: number; a?: ImageAlign }

const IMG_RE = /!\[([^\]]*)\]\(media:([0-9a-f]{64})(#[^)\s]*)?\)/g

export function parseFragment(frag: string | undefined): ImageParams {
  const out: ImageParams = {}
  for (const part of (frag ?? '').replace(/^#/, '').split('&')) {
    const [k, v] = part.split('=')
    if (k === 'w' && Number(v) > 0) out.w = Math.round(Number(v))
    if (k === 'a' && (v === 'left' || v === 'right' || v === 'center')) out.a = v
  }
  return out
}

/** Décompose la valeur de l'attribut src d'une image locale (`media:<hash>#…`). */
export function parseMediaSrc(src: string): { hash: string } & ImageParams {
  const m = src.match(/^media:([0-9a-f]{64})(#.*)?$/)
  return m ? { hash: m[1], ...parseFragment(m[2]) } : { hash: '' }
}

export function countImages(text: string): number {
  return [...text.matchAll(IMG_RE)].length
}

/** Modifie la taille / l'alignement de la n-ième image du texte. `w: null` / `a: null` retirent le réglage. */
export function setImageParams(text: string, index: number, patch: { w?: number | null; a?: ImageAlign | 'inline' | null }): string {
  let i = -1
  return text.replace(IMG_RE, (full, alt: string, hash: string, frag: string | undefined) => {
    i++
    if (i !== index) return full
    const cur = parseFragment(frag)
    const w = patch.w === undefined ? cur.w : patch.w === null ? undefined : Math.max(24, Math.round(patch.w))
    const a = patch.a === undefined ? cur.a : patch.a === null || patch.a === 'inline' ? undefined : patch.a
    const parts: string[] = []
    if (w) parts.push(`w=${w}`)
    if (a) parts.push(`a=${a}`)
    return `![${alt}](media:${hash}${parts.length ? '#' + parts.join('&') : ''})`
  })
}
