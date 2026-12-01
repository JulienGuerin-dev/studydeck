/** Consigne à donner à une IA pour qu'elle génère un fichier d'import valide. */
export const AI_PROMPT = "Tu dois produire un fichier JSON de cartes mémoire (flashcards) au format « studydeck », à partir du cours que je te fournis.\n\nRÈGLES DE FORMAT\n- Réponds uniquement avec un bloc JSON valide (UTF-8), sans commentaire.\n- Structure :\n{\n  \"format\": \"studydeck\",\n  \"version\": 1,\n  \"name\": \"Nom du cours\",\n  \"folders\": [\n    {\n      \"name\": \"Nom du dossier\",\n      \"cards\": [ { \"front\": \"Question\", \"back\": \"Réponse\" } ],\n      \"folders\": [ { \"name\": \"Sous-dossier\", \"cards\": [ ... ], \"folders\": [ ... ] } ]\n    }\n  ],\n  \"cards\": [ { \"front\": \"...\", \"back\": \"...\" } ]\n}\n- \"folders\" et \"cards\" sont facultatifs à chaque niveau ; la profondeur des dossiers est libre.\n- \"front\" (recto) et \"back\" (verso) sont obligatoires, non vides, en Markdown.\n- Formules mathématiques en LaTeX : $...$ dans le texte, $$...$$ pour une formule centrée. N'oublie pas de doubler les antislashs dans le JSON (\\\\frac, \\\\int…).\n- Markdown autorisé : **gras**, *italique*, titres (##), listes (- et 1.), tableaux (| a | b |), blocs de code (```).\n- Une carte = une seule notion. Recto : question précise. Verso : réponse complète (définition, énoncé, conditions, exemple).\n- TITRE : commence chaque recto par « ## Titre court » puis un retour à la ligne (\\n) et la question. Le titre sert à retrouver la carte dans la bibliothèque et n'est pas affiché pendant la révision.\n- ORDRE : l'ordre des dossiers et des cartes dans le fichier est conservé par l'application ; range-les dans l'ordre pédagogique du cours.\n\n QUESTIONS : Avant de commencer à créer les cartes, pose moi les trois question suivante : \n1) Dans quelle langue doivent être rédigée le recto et les verso des cartes\n2) Sur quel cours doivent etre basée les cartes : Le cours envoyé avec ce message, le cours envoyé précédemment dans la conversation, la conversation global ?\n3) Autres questions pour préciser la création ?\n\nOrganise les cartes par matière > chapitre > notion avec des dossiers imbriqués."

export const EXAMPLE_DECK = {
  format: 'studydeck',
  version: 1,
  name: 'Exemple — Mathématiques',
  folders: [
    {
      name: 'Analyse',
      folders: [
        {
          name: 'Dérivées',
          cards: [
            { front: '## Dérivée en un point\nDéfinir la dérivée de $f$ en $a$.', back: "$$f'(a)=\\lim_{h\\to 0}\\frac{f(a+h)-f(a)}{h}$$\n\nLe nombre dérivé est la pente de la tangente à la courbe en $a$." },
            { front: 'Dérivées usuelles', back: '| $f(x)$ | $f\'(x)$ |\n| --- | --- |\n| $x^n$ | $n x^{n-1}$ |\n| $e^x$ | $e^x$ |\n| $\\ln x$ | $\\frac{1}{x}$ |' },
          ],
        },
        { name: 'Suites', cards: [{ front: 'Quand une suite $(u_n)$ est-elle de Cauchy ?', back: "$\\forall \\varepsilon>0,\\ \\exists N,\\ \\forall p,q\\ge N,\\ |u_p-u_q|<\\varepsilon$" }] },
      ],
    },
    { name: 'Algèbre', cards: [{ front: "## Pythagore\nÉnoncer le théorème de Pythagore.", back: "Dans un triangle rectangle d'hypoténuse $c$ : $a^2+b^2=c^2$." }] },
  ],
  cards: [],
}
