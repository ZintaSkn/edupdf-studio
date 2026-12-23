# Espace admin de zintaservices.com

Adresse : `https://zintaservices.com/admin/`. On y ajoute, modifie, archive et supprime les contenus des trois sections
(Éducation, Électronique, Bio santé) : produits, annonces, astuces, vidéos, photos, prix, réponses aux commentaires et
panneaux de l'accueil. Le site se met à jour dès qu'on clique sur « Publier », sans nouvelle publication technique.

## Mise en service (une seule fois)

1. **Base et stockage** : fait le 23 décembre 2026 (base `zinta-contenus`, stockage privé `zintaservices-medias`, en Europe de
   l'Ouest ; identifiant dans `tools/pages-functions/wrangler.toml`).
2. **Connexion par code e-mail**, dans le tableau de bord Cloudflare, « Zero Trust » :
   choisir un nom d'équipe et l'offre gratuite ; vérifier que « One-time PIN » est actif ; créer une application
   « Self-hosted » avec les deux chemins `zintaservices.com/admin` et `zintaservices.com/api/admin` ; ajouter une règle
   « Allow » limitée aux adresses e-mail autorisées. Noter l'« Application Audience (AUD) Tag ».
3. **Réglages secrets** (depuis `tools/pages-functions`), valeurs jamais écrites dans le dépôt :
   `npx wrangler@4 pages secret put ACCESS_EQUIPE` (nom d'équipe, sans `.cloudflareaccess.com`), puis `ACCESS_AUD` et
   `ADMIN_EMAILS` (adresses séparées par des virgules). Sans ces trois réglages, l'espace admin refuse tout le monde.
4. **Publication** : `node tools/publier-site.js` depuis la racine.

**Ne plus publier avec `wrangler pages deploy site` depuis la racine** : l'espace admin et les contenus disparaîtraient du site
(ils resteraient dans la base ; republier avec le bon script les ramène).

## Utilisation

- **Brouillon / Publier / Archiver** : un brouillon n'est visible que dans l'admin ; un contenu archivé quitte le site et peut
  être restauré ; seule une archive peut être supprimée définitivement.
- **Dates** : une annonce ou une offre peut commencer et finir à une date choisie.
- **Photos** : allégées automatiquement avant l'envoi. **Vidéos** : MP4 ou WebM de 95 Mo au plus, ou un lien YouTube.
- **Commentaires** : jamais visibles avant validation.
- **Bio santé** : la mention « ne remplacent pas l'avis d'un médecin » s'ajoute seule aux astuces.

## Essai sur ce PC

Créer `tools/pages-functions/.dev.vars` avec `ADMIN_LOCAL=oui` (ignoré par Git, sans effet hors de `localhost`), puis depuis
`tools/pages-functions` : `npx wrangler@4 d1 migrations apply zinta-contenus --local` et
`npx wrangler@4 pages dev --d1 DB=09f1b04e-ece0-43e8-a3f6-d62dce6ba8d4 --r2 MEDIAS=zintaservices-medias`.
Tests automatiques : `node tools/pages-functions/test.mjs`.

## Sauvegarde

`npx wrangler@4 d1 export zinta-contenus --remote --output sauvegarde.sql` (à garder hors du dépôt : elle contient les commentaires).
