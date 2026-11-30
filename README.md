# T2G.occasion — Boutique de pièces détachées moto d'occasion

Site e-commerce animé : catalogue trié par **marque → modèle → année**, fiches pièces, panier, **paiement en ligne Stripe** et **espace vendeur** pour publier vos annonces avec photos.

## Démarrage

```bash
npm install
cp .env.example .env     # puis éditez .env (mot de passe admin, clés Stripe)
npm start
```

- Site : http://localhost:3000
- Espace gérant : http://localhost:3000/admin (identifiant `gerant`, mot de passe `change-moi` par défaut — à changer)

Au premier lancement, 20 pièces d'exemple sont chargées. Supprimez-les depuis l’espace gérant, ou effacez `data/db.json` pour repartir à zéro.

## Espace gérant

Adresse : **/admin** (par ex. `https://votre-domaine.fr/admin`), ou le petit lien « Accès gérant » tout en bas du pied de page.

- **Connexion** : identifiant + mot de passe. Au premier démarrage, ce sont `ADMIN_USER` / `ADMIN_PASSWORD` du fichier `.env` (par défaut `gerant` / `change-moi`).
- **Changez-les immédiatement** dans l'onglet **Mon compte**. Le mot de passe est stocké chiffré (scrypt) ; le changer déconnecte les autres appareils.
- **Mot de passe oublié** : ajoutez `ADMIN_RESET=1` dans `.env`, redémarrez (les identifiants du `.env` sont rétablis), puis retirez la ligne.
- Après 8 essais ratés, la connexion est bloquée 15 minutes. Une session dure 12 heures.

### Gérer les articles

- **+ Nouvel article** : titre, référence (vide = automatique `T2G-0001`, `T2G-0002`… ; sinon votre propre référence, unique), catégorie, marque, modèle, années compatibles, autres modèles compatibles, km de la moto donneuse, prix, stock, état, description, photos.
- **Photos** : glisser-déposer jusqu'à 12 photos (10 Mo max chacune). Boutons ← → pour l'ordre, ★ pour choisir la photo principale, ✕ pour retirer.
- **Aperçu en direct** de la carte telle qu'elle apparaîtra dans le catalogue.
- **Liste des articles** : recherche, filtre (en ligne / masqués / vendus), Modifier, **Dupliquer** (pratique pour plusieurs pièces d'une même moto), Masquer/Publier, Supprimer (cliquer deux fois pour confirmer).

Quand une pièce est vendue, son stock baisse automatiquement. À 0, elle disparaît du catalogue. L'onglet **Commandes** affiche l'acheteur, l'adresse de livraison et un bouton « Marquer expédiée ».

## Espace client

Adresse : **/compte** (icône « personnage » dans la barre du haut, ou « Mon compte » dans le menu).

- **Création de compte** : prénom, nom, e-mail, téléphone (facultatif), mot de passe (8 caractères min.), consentement RGPD obligatoire, inscription aux arrivages facultative.
- **Connexion** par e-mail + mot de passe (8 essais ratés → blocage 15 min). Session de 30 jours. Mots de passe chiffrés (scrypt).
- **Mes commandes** : historique avec statut « En préparation » / « Expédiée » (mis à jour quand vous cliquez « Marquer expédiée » dans l'espace gérant).
- **Mes informations** : nom, e-mail, téléphone, adresse de livraison.
- **Sécurité** : changement de mot de passe, suppression du compte (droit à l'effacement ; les commandes passées sont conservées pour la comptabilité).
- Au paiement, si le client est connecté, son e-mail est pré-rempli sur Stripe et la commande est rattachée à son compte. L'achat sans compte reste possible.
- Côté gérant : onglet **Clients** (coordonnées, nombre de commandes, total dépensé, inscription aux arrivages).

### Mot de passe oublié (automatique)

1. Sur `/compte`, le client clique **« Mot de passe oublié ? »** et saisit son e-mail.
2. Il reçoit un e-mail avec un lien sécurisé, **valable 1 heure et utilisable une seule fois**.
3. Le lien ouvre `/reinitialiser` : il choisit un nouveau mot de passe et se retrouve connecté.
4. Un e-mail de confirmation « Votre mot de passe a été modifié » lui est envoyé. Ses autres appareils sont déconnectés.

Sécurité : le site répond la même chose que l'adresse ait un compte ou non (impossible de deviner qui est client) ; 3 demandes max par adresse et par 15 minutes ; seule une empreinte du lien est stockée.

Le client reçoit aussi un e-mail de bienvenue à l'inscription.

### Configurer l'envoi des e-mails

Remplissez les lignes `SMTP_*` et `MAIL_FROM` du fichier `.env` avec les accès de votre fournisseur, puis redémarrez :

| Fournisseur | SMTP_HOST | SMTP_PORT | Identifiants |
|---|---|---|---|
| Brevo (gratuit jusqu'à 300 e-mails/jour) | `smtp-relay.brevo.com` | 587 | identifiant SMTP + clé SMTP (Paramètres → SMTP & API) |
| Mailjet | `in-v3.mailjet.com` | 587 | clé API + clé secrète |
| OVH (boîte mail du domaine) | `ssl0.ovh.net` | 465 + `SMTP_SECURE=true` | adresse + mot de passe de la boîte |

Au démarrage, la ligne « E-mails → SMTP … » confirme la configuration. Sans configuration, les e-mails s'affichent dans la console du serveur (pratique pour tester). Pour éviter les courriers indésirables, déclarez votre domaine chez le fournisseur (enregistrements SPF/DKIM).

## Factures et avoirs

- **Émission automatique** : à chaque paiement, une facture PDF est créée (numérotation continue `F-2026-0001`, `F-2026-0002`…), jointe à l'e-mail de confirmation et téléchargeable par le client dans « Mon compte → Mes commandes ».
- **Contenu figé** : une facture émise ne change plus, même si les informations de l'entreprise sont modifiées ensuite. Date de facture = date d'émission ; date de vente = date du paiement.
- **Espace gérant → Mon entreprise** : dénomination, forme, capital, siège, SIRET, RCS, régime de TVA (franchise art. 293 B, biens d'occasion art. 297 A, ou TVA 20 %), mentions de bas de facture, et « Voir une facture d'exemple ». Pré-rempli avec les informations de T2G (SAS, Ivry-la-Bataille, RCS Évreux).
- **Espace gérant → Commandes** : bouton « Facture … · PDF » sur chaque commande ; « Rembourser cette commande (avoir) » crée un avoir `A-2026-0001` qui annule la facture (le remboursement d'argent se fait dans Stripe) et peut remettre les pièces en vente ; « Exporter pour le comptable (ZIP) » donne les PDF du mois et le journal des ventes (CSV).
- **Espace gérant → Articles** : chaque pièce vendue affiche le numéro de sa ou ses factures (cliquable).
- Les commandes payées avant la mise en place des factures reçoivent leur facture au démarrage du serveur.
- **Espace gérant → Vente sur place** : pour une pièce remise en main propre (atelier, salon, retrait). Client (nom obligatoire), pièces du catalogue (recherche) ou lignes libres (ex. montage), prix modifiable, date et moyen de paiement (espèces, CB sur place, chèque, virement). La facture prend le numéro suivant de la **même série** que le site, indique « Remise en main propre » et le moyen de paiement, sans mention de droit de rétractation ; la pièce sort du stock. Onglets « Saisie » et « Aperçu de la facture » : la facture s'affiche telle qu'elle sera imprimée (brouillon avec numéro provisoire, liste de ce qui manque), puis définitive après validation. Boutons « Imprimer la facture » et « Télécharger le PDF », envoi au client par e-mail en option.
- **Envoyer à la comptable** : renseignez son e-mail dans « Mon entreprise », puis Commandes → choisissez le mois → « Envoyer à la comptable » (ZIP des factures et avoirs + journal des ventes, avec le canal de vente et le moyen de paiement).

## Nouveaux arrivages (abonnés)

- **Inscription** : formulaire « Nouveaux arrivages » en bas de chaque page, ou case « me prévenir des nouveaux arrivages » dans le compte client. L'abonné reçoit un e-mail de confirmation avec un lien de désinscription.
- **Désinscription** en un clic via le lien de l'e-mail (page `/desinscription`). La suppression d'un compte client retire aussi l'adresse.
- **Espace gérant → Abonnés** : liste fusionnée sans doublons (source « Pied de page » ou « Compte client »), recherche, « Retirer », et **Exporter (CSV)** (séparateur `;`, compatible Excel).
- **Envoyer un e-mail d'arrivages** : importez le CSV dans Brevo (Contacts → Importer), puis créez une campagne. Brevo ajoute automatiquement son propre lien de désinscription ; pensez à retirer ici les personnes qui se désinscrivent chez Brevo (ou réimportez la liste à chaque envoi).

## Suivi des commandes

1. **Après le paiement**, le client reçoit automatiquement un e-mail « Commande confirmée » (détail, total, adresse de livraison).
2. **Expédition** : espace gérant → onglet **Commandes** → filtre « À expédier ». Pour chaque commande, choisissez le transporteur (Colissimo, Mondial Relay, Chronopost, DPD, GLS, UPS, DHL ou « Autre » avec un lien de suivi), saisissez le numéro de suivi, laissez cochée « Prévenir le client par e-mail », puis **Marquer expédiée**.
3. Le client reçoit l'e-mail **« Votre commande est expédiée »** avec le numéro et un bouton **Suivre mon colis** (lien direct vers le site du transporteur).
4. Dans **Mon compte → Mes commandes**, il voit l'avancement (Payée → En préparation → Expédiée), le transporteur, le numéro et le bouton **Suivre mon colis**.

Une erreur de numéro ? « Modifier le suivi » (avec ou sans nouvel e-mail). Expédiée par erreur ? « Annuler l'expédition ».

## Activer les vrais paiements (Stripe)

Sans clé Stripe, le site fonctionne en **mode démo** : les paiements sont simulés.

1. Créez un compte sur https://dashboard.stripe.com et activez-le (SIRET, IBAN).
2. **Développeurs → Clés API** : copiez la clé secrète dans `.env` → `STRIPE_SECRET_KEY=sk_live_...` (ou `sk_test_...` pour tester avec la carte `4242 4242 4242 4242`).
3. **Développeurs → Webhooks → Ajouter un endpoint** :
   - URL : `https://votre-domaine.fr/api/webhook`
   - Événements : `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`
   - Copiez le « secret de signature » dans `.env` → `STRIPE_WEBHOOK_SECRET=whsec_...`
4. Mettez `BASE_URL=https://votre-domaine.fr` dans `.env`, puis redémarrez.

Le client paie sur la page sécurisée de Stripe (CB, Apple Pay, Google Pay), qui collecte aussi son adresse et son téléphone. Les données bancaires ne passent jamais par votre serveur.

## Livraison

Dans `.env` : `SHIPPING_CENTS` (frais, 990 = 9,90 €), `FREE_SHIPPING_FROM_CENTS` (livraison offerte à partir de, 15000 = 150 €), `SHIP_COUNTRIES` (pays acceptés).

## Mise en ligne

Il faut un hébergeur qui fait tourner Node.js 18+ avec un **disque persistant** (le catalogue, les comptes et les commandes sont dans `data/`, les photos dans `public/uploads/`) : o2switch (Node.js via cPanel), Render ou Railway avec un volume, un VPS (OVHcloud, Scaleway, Hetzner)… Placez le site derrière HTTPS et renseignez `BASE_URL`. Sauvegardez régulièrement `data/` et `public/uploads/`.

## Aperçu sans serveur

Pour montrer une modification avant de la mettre en ligne :

```bash
npm run apercu
```

Le dossier `apercu/` (non versionné) contient une version du site qui fonctionne **sans serveur** : l'API est simulée dans le navigateur (`scripts/apercu/mock-api.js`) avec les pièces d'exemple. On peut la publier comme simple page web (par ex. un artefact claude.ai) et tout y essayer : catalogue, panier, paiement simulé, comptes clients, espace gérant (identifiant `gerant`, mot de passe `demo`). Aucun vrai paiement ni e-mail n'en part, et les données restent dans le navigateur de chacun.

Si une nouvelle route est ajoutée dans `server.js`, ajoutez son équivalent simulé dans `scripts/apercu/mock-api.js`.

## Structure

```
server.js              API : catalogue, paiement Stripe + webhook, espace gérant, comptes clients, suivi, factures
mailer.js              e-mails (bienvenue, mot de passe oublié, confirmation, expédition)
invoices.js            factures et avoirs : numérotation, contenu figé, PDF, journal des ventes
seed.js                pièces d'exemple chargées au premier démarrage
public/
  index.html           accueil (logo sur disque animé, recherche par moto, arrivages…)
  catalogue.html       catalogue + filtres marque / modèle / année
  piece.html           fiche pièce
  compte.html          espace client (connexion, inscription, commandes, informations)
  reinitialiser.html   nouveau mot de passe (lien reçu par e-mail)
  admin.html           espace gérant
  succes.html / annule.html / 404.html
  css/style.css        design (noir/blanc, accent bleu T2G #00aeef, typo Barlow Condensed)
  js/                  animations (GSAP + ScrollTrigger + Lenis) et logique des pages
  img/                 logo, icônes, illustrations des pièces d'exemple
scripts/make-art.js    régénère les illustrations des pièces d'exemple
scripts/apercu/        fabrication de l'aperçu sans serveur
```

À personnaliser : e-mail et téléphone de contact dans `public/js/app.js` (pied de page), `public/index.html` (bandeau « rachat ») et `public/js/compte.js`.
