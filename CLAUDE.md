# T2G.occasion — notes pour Claude

Boutique en ligne de pièces détachées moto d'occasion (Node.js + Express, stockage JSON dans `data/db.json`, front en HTML/CSS/JS sans framework, animations GSAP + Lenis). Le `README.md` décrit toutes les fonctions et la configuration.

## Le gérant
- Le propriétaire du site n'est pas développeur et écrit en français : répondre en français, sans jargon, avec des étapes concrètes.
- Il demande des changements en langage courant ; montrer le résultat (aperçu cliquable ou capture) plutôt que du code.

## Montrer chaque modification avant la mise en ligne
1. Faire la modification dans `public/`, `server.js`, `mailer.js`…
2. Si une route d'API est ajoutée ou modifiée dans `server.js`, faire la même chose dans `scripts/apercu/mock-api.js` (API simulée de l'aperçu).
3. `npm run apercu` → génère `apercu/` (ignoré par git). Le script avertit s'il reste des liens absolus qui ne marcheraient pas dans l'aperçu.
4. Publier `apercu/index.html` comme artefact claude.ai avec les autres fichiers de `apercu/` en fichiers annexes, et donner le lien. Identifiants de l'espace gérant dans l'aperçu : `gerant` / `demo`.
   - L'hébergeur des artefacts répond « not found » aux adresses avec `?` ou à `/` : le script remplace déjà ces liens (`#?param=…`, `index.html`). Dans le code du site, garder des chemins `/page` et `location.search` normaux ; c'est le script qui adapte.

## Tests
- `npm install` puis `node server.js` (port 3000, mode démo sans clé Stripe, e-mails affichés dans la console sans `SMTP_HOST`).
- Tester les parcours dans Chromium/Playwright (déjà installé) sur ordinateur et téléphone (390 px), puis supprimer `data/db.json` et les fichiers de test de `public/uploads/` avant de committer.
- Identifiants gérant par défaut du vrai serveur : `gerant` / `change-moi`.

## Factures (`invoices.js`)
- Ne jamais modifier une facture ou un avoir déjà émis (`order.invoice`, `order.creditNote`) ni réutiliser un numéro : obligation légale. Toute correction passe par un avoir.
- Les informations de l'entreprise viennent de `db.data.company` (onglet « Mon entreprise »), copiées dans la facture au moment de l'émission.
- Contrôler un PDF : `pdftoppm -png -r 70 fichier.pdf sortie` puis regarder l'image.

## Règles
- Ne jamais committer `.env`, `data/`, `public/uploads/*` ni `apercu/`.
- Design : noir/blanc, un seul accent bleu `#00aeef` (variable `--giallo` dans `style.css`), majuscules Barlow Condensed, angles droits, pas d'ombres.
- Le logo est `public/img/logo-t2g-800.webp` (fond transparent) ; ne pas le déformer (garder `height: auto`).
