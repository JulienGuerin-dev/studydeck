# Mettre à jour vers la v1.3.1

⚠️ **Les deux appareils (PC et iPhone) doivent être mis à jour avant de resynchroniser** : le modèle de données a changé (positions des cartes et des dossiers) et une synchronisation entre deux versions différentes est refusée avec un message clair.

## 0. Avant tout : sauvegardes
Sur le PC **et** sur l'iPhone : *Paramètres → Sauvegarde → Créer une sauvegarde*. Gardez les deux fichiers.

## 1. PC
1. Fermez StudyDeck.
2. Supprimez l'ancien dossier `StudyDeck` (vos données sont dans `%APPDATA%\StudyDeck`, elles ne sont pas touchées).
3. Extrayez `StudyDeck-Windows-v1.3.1.zip`, puis double-cliquez sur **`Installer-StudyDeck.bat`** (remplace l'ancienne version, recrée les raccourcis) — ou lancez directement `StudyDeck.exe`.
4. Au premier lancement, **vos cartes et votre historique sont conservés** ; rien à migrer : vos cartes, étapes et types de matières sont inchangés. Les cartes gardent leur ordre de création ; vous pouvez ensuite les réorganiser.

## 2. GitHub (pour l'iPhone)
1. Extrayez `StudyDeck-code-source-v1.3.1.zip`.
2. Sur la page de votre dépôt : **Add file → Upload files**, glissez le contenu du dossier `studydeck` extrait (sans `node_modules`, `dist`, `release`), puis **Commit changes**. Le fichier `.github/workflows/deploy.yml` n'a pas changé : inutile de le renvoyer.
3. Onglet **Actions** : attendez que « Déploiement GitHub Pages » devienne vert (≈ 2 min).

## 3. iPhone
1. Connecté à Internet, ouvrez **StudyDeck depuis l'icône de l'écran d'accueil**, laissez-le charger quelques secondes, puis fermez-le complètement (balayage vers le haut) et rouvrez-le : la nouvelle version est active (la bibliothèque propose le sélecteur « Liste compacte / Défilement » et la révision demande l'ordre des cartes).
2. Si l'ancienne version persiste : réessayez une fois en ayant du réseau. Dernier recours : supprimer l'icône puis réinstaller — **faites d'abord la sauvegarde** (étape 0), car cela efface les données locales de l'iPhone ; restaurez-la ensuite.

## 4. Resynchroniser
Paramètres → Synchronisation → « Afficher le code » sur le PC, etc. Les types de matières, emojis et étapes se synchronisent.

## À savoir
- Si une ancienne synchronisation par fichier (`.studysync` de la v1.1) traîne, elle sera refusée : recréez-en un.
- Le test de connexion (« Tester la connexion seulement ») reste disponible.
