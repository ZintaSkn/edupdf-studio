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

- **Se déconnecter** (en haut à droite) : ferme la session Cloudflare Access partout, y compris dans les autres onglets et sur les
  autres appareils (en 30 secondes au plus), puis revient à l'accueil du site. Pour rentrer, il faut un nouveau code e-mail.
- **Brouillon / Publier / Archiver** : un brouillon n'est visible que dans l'admin ; un contenu archivé quitte le site et peut
  être restauré ; seule une archive peut être supprimée définitivement.
- **Dates** : une annonce ou une offre peut commencer et finir à une date choisie.
- **Photos** : allégées automatiquement avant l'envoi. **Vidéos** : MP4 ou WebM de 95 Mo au plus, ou un lien YouTube.
- **Commentaires** : jamais visibles avant validation.
- **Bio santé** : la mention « ne remplacent pas l'avis d'un médecin » s'ajoute seule aux astuces.

## Commandes

L'onglet « Commandes » garde chaque commande envoyée depuis le panier ou la page « Commander une licence ». On peut aussi en
ajouter une à la main (téléphone, visite) ou en collant un message SknEDU-studio qui contient un code « SKNC. ».

1. **Reçue** : le client a cliqué sur un bouton d'envoi. Cela ne prouve ni que le message est parti, ni qu'il a payé.
   Vérifier l'argent reçu dans Wave ou MTN, saisir le montant, puis « Marquer payée ».
2. **Payée, à livrer** : pour une licence, l'admin affiche la commande à copier dans PowerShell. La clé est créée **sur le PC**,
   où se trouve la clé de signature ; elle n'est jamais envoyée au site ni enregistrée dans le registre.
3. **Livrée** : une fois la clé ou les articles remis au client.

Les étapes de livraison de chaque logiciel sont affichées dans la commande dès qu'elle est payée, et dans le « Guide » en haut
de l'onglet. Elles sont écrites dans `tools/pages-functions/admin/admin.js` (`LOGICIELS`) : à tenir à jour si un outil, un dossier
ou un menu change.

Le total est recalculé par le serveur avec les prix officiels ; un prix différent affiché au client est signalé en rouge.
Une commande annulée peut être supprimée définitivement, par exemple si un client demande l'effacement de ses données.

## Licences créées en ligne (coffre)

Le dossier `coffre/` est un service Cloudflare séparé, sans adresse publique. Seul l'espace admin peut l'appeler. Il garde les clés
de signature en ligne, une par logiciel, différentes de la clé principale qui reste sur le PC.

- **Seules les adresses autorisées** (`ADMIN_EMAILS`), l'une ou l'autre, peuvent créer ou revoir une licence, depuis n'importe quel ordinateur, téléphone, navigateur ou
  lieu. Le coffre vérifie lui-même la connexion Cloudflare Access ; aucun appareil n'est à enregistrer.
- **Date et heure exactes** : chaque clé contient l'instant de sa création (champ `creee`), donné par l'horloge du serveur et
  affiché en heure d'Abidjan. L'heure de l'appareil utilisé ne compte pas.
- **Une clé à la fois** : au moins 60 secondes (`DELAI_SECONDES`) entre deux clés, toutes commandes confondues. Une école de
  12 postes reçoit ses 12 clés en 11 minutes environ ; la création continue si la page est fermée.
- **Commande payée**, au montant complet ; la durée et la quantité viennent de la commande. Une commande annulée arrête la suite.
- Au plus 20 commandes livrées dans les 24 heures (`LIMITE_JOUR`), chacune une seule fois ; « Revoir la clé » redonne la même.

**Mauvais code de poste ou nouvel ordinateur (SknIADetector)** : « Remplacer la licence », dans la commande, crée une nouvelle clé pour un
autre poste. Une seule fois par commande, avec la même échéance. L'ancienne clé reste valable sur son ordinateur, car le logiciel
fonctionne sans Internet. Le code d'exemple des anciens formulaires est refusé.

Chaque demande et chaque affichage de clé sont notés au journal et signalés par e-mail. Le coffre garde le contenu des licences
créées (nom, e-mail ou code du poste), même si la commande est ensuite supprimée.

**Risque à connaître** : la boîte e-mail qui reçoit le code de connexion ouvre aussi la création des licences. Elle doit avoir un mot
de passe unique et la validation en deux étapes. Sur un appareil partagé, toujours cliquer sur « Se déconnecter ».

**Mise en service**, seulement quand une version publiée des logiciels et du service `server/` accepte les nouvelles clés publiques :

1. `node coffre/creer-cles.mjs <dossier-prive>` sur le PC du vendeur, puis intégrer les clés publiques affichées aux logiciels.
2. Depuis `coffre/` : `npx wrangler@4 secret put` pour `ACCESS_EQUIPE`, `ACCESS_AUD` (les mêmes que le site), `ADMIN_EMAILS`,
   `CLE_SKNEDU`, `CLE_SKNIA` et `ALERTE_EMAIL` (adresse vérifiée dans Email Routing). Sans la clé d'un logiciel, l'admin affiche
   l'ancienne méthode, sur le PC.
3. Autoriser les mêmes adresses dans la règle **Allow** de Cloudflare Access et dans `ADMIN_EMAILS` du site.

Clé volée : supprimer le secret du logiciel concerné (la création s'arrête aussitôt), créer une autre clé, puis publier une version
qui n'accepte plus l'ancienne. Ajouter un logiciel : une entrée dans `coffre/produits.js`. Tests : `node coffre/test.mjs`.

## Essai sur ce PC

Créer `tools/pages-functions/.dev.vars` avec `ADMIN_LOCAL=oui` (ignoré par Git, sans effet hors de `localhost`), puis depuis
`tools/pages-functions` : `npx wrangler@4 d1 migrations apply zinta-contenus --local` et
`npx wrangler@4 pages dev --d1 DB=09f1b04e-ece0-43e8-a3f6-d62dce6ba8d4 --r2 MEDIAS=zintaservices-medias`.
Tests automatiques : `node tools/pages-functions/test.mjs`.

## Sauvegarde

`npx wrangler@4 d1 export zinta-contenus --remote --output sauvegarde.sql` (à garder hors du dépôt : elle contient les commentaires et les commandes, donc des coordonnées de clients).

## Stocks (produits physiques)

- **Le stock ne se saisit pas** : il est la somme des mouvements (entrée, vente, perte, retour, comptage). Un mouvement ne se modifie ni ne s'efface ; une erreur se corrige par un comptage, avec sa raison.
- **Lots** : une sortie prend d'abord le lot qui périme le plus tôt. Un lot périmé n'est plus compté comme disponible.
- **Commandes** : « Marquer payée » réserve les produits, « Marquer livrée » les sort du stock, revenir en arrière les remet dans leurs lots. Sans stock suffisant, la livraison est refusée. Un produit relié à une fiche du site est reconnu seul ; les autres se choisissent dans la commande.
- **Site** : une fiche reliée au stock passe seule en « indisponible » quand il n'en reste plus, et affiche « Plus que N en stock » sous le stock de sécurité.
- **À commander** : rythme de vente sur 90 jours × délai du fournisseur + stock de sécurité. La quantité proposée couvre 30 jours après la livraison.
- **Exemples** : codes à partir de 9001, jamais visibles sur le site. Un exemple modifié devient un vrai produit.

## Entreprise (RCCM)

Le RCCM et le siège s'affichent dans les mentions légales et les conditions de vente seulement après « Verrouiller et publier ». Pour les changer, il faut déverrouiller en retapant le numéro ; ils disparaissent du site jusqu'au prochain verrouillage. Chaque action est notée au journal.

## Alertes par e-mail

Le dossier `alertes/` est un service Cloudflare séparé, sans adresse publique. Il envoie au vendeur :

- **une alerte** à chaque nouvelle commande ou nouveau commentaire, au plus une toutes les 10 minutes (le reste est regroupé dans la suivante) ;
- **un résumé** chaque matin après 7 h (heure d'Abidjan), s'il y a quelque chose à faire : commandes à livrer ou à vérifier, ruptures, quantités à commander, péremptions, commentaires à valider.

Ces e-mails ne contiennent ni nom, ni téléphone, ni message d'un client. En cas de panne d'envoi, un minuteur réessaie toutes les 10 minutes. Mise en service : depuis `alertes/`, `npx wrangler@4 secret put ALERTE_EMAIL` (adresse vérifiée dans Email Routing). Sans ce réglage, rien n'est envoyé. Tests : `node alertes/test.mjs`.
