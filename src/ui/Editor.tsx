import { useState } from 'react'
import { createCard, moveCard, updateCard } from '../domain/folders'
import { Modal, confirmAsk, toast } from './dialogs'
import { FaceEditor } from './FaceEditor'
import { FolderSelect, useLibrary } from './store'

export function CardEditor({ cardId, folderId, onClose, onSaved }: {
  cardId?: string; folderId?: string; onClose: () => void; onSaved?: (id: string) => void
}) {
  const lib = useLibrary()
  const existing = cardId ? lib.cards.find((c) => c.id === cardId) : undefined
  const [front, setFront] = useState(existing?.front ?? '')
  const [back, setBack] = useState(existing?.back ?? '')
  const [folder, setFolder] = useState<string | null>(existing?.folderId ?? folderId ?? null)
  const [busy, setBusy] = useState(false)
  const dirty = front !== (existing?.front ?? '') || back !== (existing?.back ?? '') || folder !== (existing?.folderId ?? folderId ?? null)
  const valid = front.trim() && back.trim() && folder

  const save = async () => {
    if (!valid || busy) return
    setBusy(true)
    try {
      let id = cardId
      if (existing) {
        await updateCard(existing.id, { front, back })
        if (folder !== existing.folderId) await moveCard(existing.id, folder!)
      } else id = (await createCard(folder!, front, back)).id
      toast('Carte enregistrée')
      onSaved?.(id!)
      onClose()
    } catch (e) { toast((e as Error).message, 'err'); setBusy(false) }
  }
  const close = async () => {
    if (!dirty || (await confirmAsk({ message: 'Fermer sans enregistrer ? Les modifications seront perdues.', okLabel: 'Fermer sans enregistrer', danger: true }))) onClose()
  }
  const onKey = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void save() }
  }

  return (
    <Modal wide title={existing ? 'Modifier la carte' : 'Nouvelle carte'} onClose={close}
      footer={<>
        <span className="muted grow hide-touch">Ctrl + Entrée pour enregistrer</span>
        <button onClick={close}>Annuler</button>
        <button className="primary" disabled={!valid || busy} onClick={save}>Enregistrer</button>
      </>}>
      <div className="editor">
        <label className="field inline"><span>Dossier</span><FolderSelect value={folder} onChange={setFolder} /></label>
        <div className="editor-grid">
          <section className="pane">
            <h3>Recto (question)</h3>
            <FaceEditor value={front} onChange={setFront} onKeyDown={onKey} autoFocus={!existing}
              placeholder={'Ex. : ## Pythagore\nÉnoncer le théorème de Pythagore.'} />
          </section>
          <section className="pane">
            <h3>Verso (réponse)</h3>
            <FaceEditor value={back} onChange={setBack} onKeyDown={onKey}
              placeholder="Ex. : Dans un triangle rectangle, $a^2+b^2=c^2$." />
          </section>
        </div>
        <details className="help">
          <summary>Aide à la saisie</summary>
          <p>Le contenu s'écrit en Markdown : <code>**gras**</code>, <code>*italique*</code>, <code>- puce</code>, <code>1. numéro</code>. Formules LaTeX : <code>$\frac{'{a}{b}'}$</code> dans le texte, <code>$$ … $$</code> centrée.</p>
          <p><strong>Titre de la carte</strong> (affiché dans la bibliothèque, masqué pendant la révision) : commencez le recto par <code>## Mon titre</code> puis une ligne pour la question. Sans titre, c'est la première phrase (jusqu'au premier « . » ou retour à la ligne) qui sert de titre.</p>
          <p><strong>Images</strong> : collez-les (Ctrl+V) ou utilisez « Image ». Dans l'aperçu, tirez le coin d'une image pour la redimensionner ; ◧ / ◨ la placent à gauche / à droite avec le texte à côté.</p>
        </details>
      </div>
    </Modal>
  )
}
