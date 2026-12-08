# MIAM

Journal alimentaire gratuit : repas, poids, sommeil, statistiques. Sans publicité, utilisable sans réseau, avec ou sans compte.

## En ligne

- Adresse principale : **https://mon-miam.netlify.app** (Netlify). Les comptes et la sauvegarde y sont gérés.
- Ancienne adresse : https://mathisbilly55-hash.github.io/MIAM/ (GitHub Pages). Elle utilise les mêmes comptes.

Chaque modification de ce dépôt met les deux adresses à jour. Sur Netlify, une mise en ligne coûte 15 crédits sur les 300 gratuits du mois : mettre `[skip netlify]` dans le message d'un envoi évite d'en dépenser une pour rien.

Ce dépôt est public et ne contient que le code. Les données des comptes sont dans l'espace privé du projet Netlify (Blobs, espace `journaux`).

## Comptes

- Inscription avec adresse mail et mot de passe (Netlify Identity). Les mots de passe ne passent jamais par le code de MIAM côté serveur.
- Pour voir ou retirer un compte : Netlify, projet `mon-miam`, **Identity**.
- Mails en français (code à 6 chiffres) : dans Netlify, **Project configuration > Environment variables**, ajouter `MAIL_USER` (adresse Gmail qui envoie) et `MAIL_PASS` (mot de passe d'application de ce compte Google), puis relancer une mise en ligne. Sans ces réglages, Netlify envoie ses propres mails, en anglais.
- Pour donner le titre d'administrateur : **Identity**, ouvrir le compte, rôle `admin`.

## Installer sur l'iPhone

1. Ouvre l'adresse dans **Safari**.
2. Appuie sur **Partager** (parfois derrière les trois points), puis **Sur l'écran d'accueil**.
3. Laisse activée l'option d'ouverture en app web, puis **Ajouter**.
4. Ouvre MIAM depuis sa nouvelle icône. Fais-le **avant** de noter ton premier repas.

## Sauvegarde automatique sur tous tes appareils

Dans MIAM : **Profil > Mon compte**. Avec le même compte sur chaque appareil, tout se sauvegarde et se retrouve seul. La sauvegarde dans un dépôt GitHub privé reste possible pour qui n'a pas de compte (**Profil > Sauvegarde automatique**).

## Le logo

Le M croqué est déjà en place, dans l'application et comme icône de l'écran d'accueil.

Pour le changer un jour, remplace ces fichiers sur GitHub en gardant les mêmes noms. Images PNG carrées, sans fond transparent :

| Fichier | Taille | Où il apparaît |
|---|---|---|
| `apple-touch-icon.png` | 180 x 180 | Icône de l'iPhone |
| `logo.png` | 1024 x 1024 | Dans l'application |
| `icon-192.png`, `icon-512.png`, `icon-maskable.png` | 192, 512, 512 | Android et ordinateur |

L'iPhone garde l'icône du jour de l'installation : pour voir la nouvelle, supprime MIAM de l'écran puis réinstalle-la. **Active d'abord la sauvegarde automatique**, car supprimer l'icône efface les données du téléphone.

## En cas de problème

| Problème | Solution |
|---|---|
| Page 404 | Attends quelques minutes, puis vérifie Settings > Pages |
| Écran noir | Vérifie que les dossiers `js`, `data` et `vendor` sont bien en ligne |
| Ancienne version | Ferme MIAM complètement, rouvre-la, appuie sur « Mettre à jour » |
| Caméra refusée | Réglages > Apps > Safari > Appareil photo > Autoriser |
| Jeton GitHub expiré | Profil > Sauvegarde automatique > Arrêter sur cet appareil, puis recommence |

## Vérifier les calculs

Ouvre `tests.html` à la même adresse.

## Sources et licences

- Aliments de base : Anses, table de composition nutritionnelle Ciqual 2025 (doi 10.57745/RDMHWY), Licence Ouverte Etalab 2.0. Données converties, sans les aliments infantiles ni ceux sans valeurs complètes. « Traces » est compté 0 et « < X » est compté X.
- Produits emballés : [Open Food Facts](https://fr.openfoodfacts.org), licence ODbL.
- Lecteur de codes-barres : barcode-detector 3.2.5 et zxing-wasm 3.1.8 (licence MIT), qrcode-generator 2.0.4 (licence MIT), zxing-cpp (Apache 2.0).

MIAM est une application d'information. Elle ne remplace pas l'avis d'un professionnel de santé.
