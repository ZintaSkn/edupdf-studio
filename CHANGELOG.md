# Historique des versions — SknEDU-studio

Toutes les versions sont publiées sur https://github.com/ZintaSkn/edupdf-studio/releases et installées
automatiquement sur les ordinateurs déjà équipés. Chaque version passe l'audit de sécurité des dépendances et
l'auto-test complet avant publication.

## [1.16.1] — Licences reçues plus vite après le paiement
- **Licences** : le logiciel accepte aussi les clés créées dans l'espace de vente en ligne de ZintaServices. L'activation ne change
  pas : Aide › Licence et édition › coller la clé › Activer. Les licences déjà actives restent valables

## [1.16.0] — Assistant IA aux derniers modèles, équations et lecture des scans modernisées
- **Assistant IA** : ChatGPT propose les modèles GPT-6 (GPT-5, arrêté par OpenAI le 11 décembre 2026, ne répondait plus)
  et Gemini les modèles 3.8 Flash et 3.5 Flash-Lite (Gemini 2.5 arrêté par Google le 1er décembre) ; un modèle arrêté
  choisi auparavant est remplacé tout seul par celui que le fournisseur recommande. Lien vers la console Claude mis à jour
- **Équations** : nouveau moteur MathJax 4, police New Computer Modern plus complète, formules de chimie (`\ce{2H2 + O2 -> 2H2O}`),
  ensembles (`\mathbb{R}`), ratures (`\cancel{x}`) ; tout fonctionne sans Internet
- **Lecture du texte des scans (OCR)** : moteur tesseract.js 7, temps de lecture d'une page réduit d'environ 18 %, même précision
- **Export Word** : bibliothèque docx 9 ; moteur PDF MuPDF 1.28.6 ; signature des PDF avec un certificat mise à jour
- **Sécurité**
  - moteur du logiciel Electron 45.7 : derniers correctifs de sécurité du navigateur intégré. Cette mise à jour automatique
    télécharge donc l'installateur complet
  - clés des assistants IA et clé de chiffrement des données protégées par la nouvelle méthode de chiffrement du système
    (l'ancienne sera retirée d'Electron) ; les clés déjà enregistrées restent valables, rien n'est à ressaisir
  - une copie d'élève reçue (classe connectée, épreuve en ligne) ne peut plus en remplacer une autre, même si deux copies
    arrivent à la même seconde
  - fichiers temporaires des conversions Word → PDF créés dans un dossier privé au nom imprévisible
  - export des évaluations vers Moodle (GIFT) : la barre oblique inverse est correctement protégée
  - surveillance d'administration : le journal de chaque poste est lu d'un seul tenant, sans décalage quand un poste
    écrit au même moment
  - aucune faille connue dans les bibliothèques livrées ; bibliothèques des outils de construction mises à jour

## [1.15.3] — Nouvelle adresse du service de licences
- Activation des licences, classe connectée et épreuve en ligne passent par licences.zintaservices.com, protégée par une
  limite de 5 activations en 10 secondes par adresse IP ; l'ancienne adresse reste en service pour les versions 1.15.2 et
  antérieures

## [1.15.2] — Correctifs de sécurité des bibliothèques
- Bibliothèque de décompression utilisée par les conversions Excel remplacée par sa version corrigée (faille « Zip Slip » ;
  la partie concernée n'était pas utilisée par le logiciel)
- Bibliothèque de signature des PDF avec un certificat mise à jour (défaut touchant certaines clés RSA rares)
- 89 bibliothèques devenues inutiles ne sont plus livrées : mise à jour sans installateur de 52 Mo au lieu de 57 Mo
- Achat et commande de licences sur le site officiel zintaservices.com ; adresse de contact : contact@zintaservices.com

## [1.15.1] — Mises à jour plus légères
- Application allégée : les fichiers jamais utilisés ne sont plus livrés (variantes inutiles du moteur de reconnaissance
  de texte, copies en double de bibliothèques). Mise à jour sans installateur : 57 Mo au lieu de 74 Mo ; installateur :
  132 Mo au lieu de 140 Mo
- Temps de réponse contrôlés à chaque version (démarrage, ouverture et enregistrement d'un manuel de 300 pages et d'un
  document scanné) : une version nettement plus lente n'est pas publiée

## [1.15.0] — Épreuve en ligne
- **Épreuve en ligne** (onglet Classe) : le sujet est envoyé par un lien valable jusqu'à une date limite (jusqu'à 31 jours),
  même quand le PC de l'enseignant est éteint ; les élèves l'ouvrent dans tout navigateur (Windows, Mac, iPad, iPhone, Android)
- Les élèves répondent en ligne, directement sur le sujet, ou envoient leur copie en PDF (ou en photos, si l'enseignant
  le permet) ; un numéro de dépôt et l'heure de réception leur sont donnés
- Les copies sont relevées automatiquement dès que le logiciel est ouvert, enregistrées en PDF verrouillé, puis effacées
  du service ; ouverture, correction et dossier des copies depuis la fenêtre de l'épreuve
- Sujet et copies chiffrés de bout en bout : le service ne peut pas les lire, et chaque copie n'est lisible que par l'enseignant
- **Zones de réponse** : les champs de formulaire du sujet (texte, cases à cocher, boutons radio, listes) deviennent de vraies
  zones de saisie pour les élèves, en ligne comme dans la classe connectée

## [1.14.2] — Audit de sécurité
- Les règles de l'établissement, la licence du poste et la période d'essai ne peuvent plus être déplacées en lançant le logiciel
  avec des variables d'environnement modifiées
- Classe connectée : limite de demandes par appareil (600 par minute, 8 envois de copie) ; dépassement consigné au journal
- Outils de développement désactivés dans le logiciel installé
- Service en ligne : limite de demandes sur le relais, refus consignés ; site : accès inter-sites retiré, contact de sécurité

## [1.14.1] — Classe connectée à distance, dossier d'échange, conversion fidèle
- **Classe connectée à distance** : nouveau lien utilisable hors du réseau de la classe (maison, 4G), chiffré de bout en bout ;
  le relais de l'éditeur transporte le document et les copies sans pouvoir les lire et ne conserve rien
- **Classe connectée** : lien copiable d'un clic ; page élève compatible avec tout navigateur (Windows, Mac, iPad, iPhone, Android) ;
  document à remplir directement dans le navigateur, en PDF ou en Word (.docx)
- **Copies verrouillées** : toute copie rendue (remplie en ligne, PDF ou photos) est enregistrée en PDF figé, non modifiable
- **Dossier d'échange** (onglet Classe) : un dossier par élève dans votre cloud (Google Drive, OneDrive, Dropbox…) ; distribution d'un
  document à toute la classe, copies reçues automatiquement, corrigé déposé dans le dossier de l'élève par un simple Enregistrer
- **Conversion PDF → Word et PowerPoint** : nouvelle « mise en page identique » (taille des pages, tableaux, diagrammes, images,
  couleurs conservés ; texte modifiable dans sa police, sa taille et sa couleur), sans LibreOffice
- **Mon abonnement IA** : fenêtre guidée en trois étapes (préparer la demande, ouvrir l'IA et coller, rapporter la réponse)

## [1.13.6] — Supprimer et extraire plusieurs pages
- Pages › Supprimer et Extraire (et la touche Suppr) ouvrent une fenêtre de choix : intervalle à taper (ex. 2-4, 7),
  cases à cocher par page, boutons page courante, paires, impaires, toutes ; préremplie avec la sélection des miniatures
- Suppression annulable (Ctrl+Z) ; impossible de supprimer toutes les pages

## [1.13.5] — Zero Trust : modèles CIA et AAA
- Autorisation : chaque appel interne vérifie son appelant ; une page étrangère au logiciel est refusée et consignée ;
  les fonctions de la console d'administration ne répondent qu'à la console
- Authentification : mot de passe administrateur limité à 5 essais, puis verrouillage progressif (1 à 15 minutes) ;
  session administrateur fermée après 15 minutes sans action
- Traçabilité : journal de sécurité local, scellé (toute ligne modifiée, supprimée ou ajoutée est détectée), consultable
  dans Aide › À propos › Journal de sécurité
- Confidentialité : la signature manuscrite est conservée chiffrée (AES-256-GCM) ; une signature enregistrée par une
  version précédente est déplacée automatiquement
- Disponibilité : l'interface se relance seule après un plantage et propose les documents non enregistrés ; si elle
  se fige, le logiciel propose d'attendre ou de la relancer
- Anglais : textes d'attente du panneau Assistant IA traduits ; langue de la page mise à jour au changement de langue

## [1.13.4] — Info-bulles sur tous les boutons et guide d'utilisation
- Chaque bouton du ruban affiche au survol son nom, son rôle et son raccourci (100 info-bulles ajoutées, en français et en anglais)
- Tampons ✔ et ✘ : ils prennent la couleur choisie (ils s'affichaient en emoji violet sous Windows)
- Guide d'utilisation illustré (captures réelles) et outil de captures automatiques pour le tenir à jour

## [1.13.3] — Mises à jour sans installateur aussi pour une installation « pour tous les utilisateurs »
- Logiciel installé pour tous les utilisateurs (C:\Program Files) avec le contrôle intelligent de Windows actif : la mise
  à jour du contenu signée fonctionne aussi, après une seule autorisation administrateur de Windows (fenêtre « Windows
  PowerShell ») ; le contenu est recopié dans le dossier protégé et revérifié sur place (SHA-512) avant l'échange, pour
  qu'aucun programme ne puisse le substituer entre-temps ; retour automatique si la nouvelle version ne démarre pas
- PowerShell de Windows appelé par son chemin complet et avec ses seuls modules système : la mise à jour ne dépend plus
  d'un PowerShell 7 installé ni de l'emplacement du dossier Documents (par exemple sur le disque D)

## [1.13.2] — Mises à jour sans installateur (contrôle intelligent de Windows)
- Quand le contrôle intelligent des applications de Windows 11 bloque l'installateur (non signé), la mise à jour se fait
  quand même : seul le contenu de l'application est remplacé (le programme, déjà autorisé par Windows, ne change pas),
  après vérification de sa signature numérique (clé de l'éditeur, Ed25519) et de ses empreintes SHA-512
- Mise en place à la fermeture du logiciel, ou tout de suite avec « Redémarrer et installer » ; l'ancienne version est
  gardée et rétablie automatiquement si la nouvelle ne démarre pas
- Nouvelle **version sans installation** (archive ZIP) pour les ordinateurs où Windows refuse l'installateur : extraire,
  lancer SknEDU-studio.exe ; raccourcis Bureau et menu Démarrer proposés au premier lancement ; mises à jour automatiques
- Auto-test : toute vérification en échec fait désormais échouer l'auto-test (même hors des étapes principales)

## [1.13.1] — Compte, essai de 30 jours, fonctions Premium et notes
(Première diffusion de ces nouveautés ; le numéro 1.13.0 n'a pas été distribué.)
- Compte obligatoire au premier démarrage (adresse e-mail ; nom et établissement facultatifs), enregistré sur l'ordinateur
- Essai de 30 jours de toutes les fonctions, lié au poste et non renouvelable (désinstallation, réinstallation ou
  nouveau compte Windows ne le remettent pas à zéro ; horloge reculée détectée)
- Après l'essai : version gratuite (lire, annoter, organiser, remplir, signer, imprimer) ; fonctions Premium avec licence
  (modification du texte, OCR, conversions, assistant IA, outils de la classe, protection, cloud automatique…)
- Licences liées à l'adresse e-mail du compte et au poste : actives sur un seul ordinateur à la fois, transférables vers un
  autre poste pour leurs jours restants (« Désactiver de ce PC »), deux licences au plus cumulées (jours additionnés) ;
  service d'activation fourni (server/, Cloudflare Workers) et vérification en ligne au moins tous les 14 jours
- Fonctions Premium marquées 🔒 et fenêtre d'explication ; contrôle également côté système
- Commande d'une licence dans l'application (Aide › Obtenir une licence) : offres et prix, paiement par WhatsApp,
  Mobile Money (Orange Money, MTN MoMo, Moov Money, Wave), e-mail ou page ; demande prête à envoyer avec un code de
  commande que l'outil de l'éditeur transforme en licence (node tools/licence.js commande … --paye)
- Outils de modification activés et désactivés d'un clic (un second clic revient à « Sélectionner ») ; « Sélectionner »
  est l'outil par défaut à l'ouverture, au changement d'onglet et après un outil à usage unique
- Nouvelle page ou diapositive identique à la précédente par défaut : même format, même orientation et même modèle
  (lignes, carreaux, portée…)
- Attribution de note : outil « Noter » (Classe et Modifier) — note sur 20 ou sur un autre barème, appréciation au choix
  ou libre, inscrite entourée en vert ou en rouge ; « Relevé des notes » avec la moyenne, à copier dans un tableur ;
  les notes sont conservées dans le PDF enregistré : le relevé fonctionne aussi après réouverture
- Ruban allégé : doublons retirés (zoom et numéro de page du panneau Propriétés, déjà dans la barre d'état ; « Équation »
  et « IA locale » de l'onglet Classe, déjà dans Modifier et Assistant IA ; « Word / PPT / Excel → PDF » de Convertir,
  identique à Ouvrir et à « Insérer / Fusionner »)
- Corrections : interface plus fluide pendant l'OCR et les conversions (statut du compte mis en cache au lieu d'être relu
  à chaque page) ; copie de récupération illisible supprimée avec un message clair au lieu d'être proposée à chaque
  démarrage, clé de chiffrement jamais écrasée ; nombre exact de documents récupérés ; version Microsoft Store :
  « Rechercher les mises à jour » indique que le Store s'en charge
- Auto-test : chaque bouton du ruban et chaque outil sont cliqués à chaque version (aucune erreur tolérée)
- Fichiers lourds : dessin des pages annulé quand il devient inutile, impression adaptée au nombre de pages, sauvegardes
  automatiques espacées pour les gros documents, aucune copie mémoire superflue à l'ouverture
- Sécurité (configuration de référence, docs/SECURITE.md) : TLS 1.3 minimum pour toutes les connexions ; copies de
  récupération et compte chiffrés en AES-256-GCM ; mot de passe administrateur renforcé (scrypt 2¹⁷) ; Zero Trust :
  l'interface ne peut ouvrir que les fichiers désignés par l'utilisateur, permissions du navigateur refusées, aucune
  navigation ni fenêtre étrangère ; revue des droits tous les 90 jours dans la console d'administration ; rotation des
  clés de licence possible
- Ouverture limitée aux documents existants d'un type pris en charge, déverrouillage Office et signature par certificat
  limités aux fichiers choisis par l'utilisateur, noms de fichiers nettoyés, classe connectée protégée contre la saturation
- Tests d'intrusion automatisés à chaque version (fichiers système, chemins inventés, liens dangereux, noms d'élèves
  piégés, jetons falsifiés) et supervision quotidienne du service d'activation (disponibilité, TLS, en-têtes, refus des
  demandes invalides) ; service d'activation durci (taille et type des demandes, 60 demandes par minute et par adresse)

## [1.12.0] — Interface entièrement en français ou en anglais
- Traduction anglaise complète : menus, ruban, boutons, info-bulles (toutes les lignes), panneau Accueil, barre d'état, fenêtres de dialogue, messages, alertes et confirmations
- Bouton 🌐 FR / EN dans la barre d'état (et Aide › Langue) : changement immédiat, sans rechargement, documents ouverts conservés
- Les messages contenant une partie variable (nom de fichier, numéro de page…) sont traduits eux aussi

## [1.11.5] — Mises à jour et contrôle intelligent des applications
- Quand le contrôle intelligent des applications de Windows 11 est appliqué, une mise à jour dont l'installateur n'est pas signé n'est plus lancée : l'application ne se ferme plus pour un installateur que Windows bloquerait, la version actuelle continue de fonctionner
- Message « installation bloquée par Windows » avec l'explication et les solutions
- Paquet Microsoft Store construit à chaque version (signé par Microsoft à la publication) ; guide docs/MICROSOFT-STORE.md
- Titulaire du projet : SEHI BI Kouahi Nestor

## [1.11.4] — Assistant IA : erreurs expliquées et solutions
- Messages clairs en français à la place des réponses techniques des fournisseurs d'IA : crédit épuisé, clé refusée, modèle introuvable, document trop long, limite atteinte, service surchargé, connexion absente
- Crédit épuisé : explique que l'API est facturée à part (un abonnement Claude Pro / Max ou ChatGPT Plus n'inclut pas de crédit API) et propose « Ajouter du crédit », « Utiliser mon abonnement (navigateur) » ou « IA locale gratuite »
- Boutons de solution sous la réponse : changer la clé, choisir un autre modèle, envoyer la page courante, réessayer
- Réglages de l'assistant : test de connexion après l'enregistrement de la clé

## [1.11.3] — Nouvelle adresse des mises à jour
- Mises à jour automatiques recherchées à la nouvelle adresse du projet : https://github.com/ZintaSkn/edupdf-studio
- Liens de l'application (À propos, code source, signalement de problèmes) mis à jour

## [1.11.2] — Aller à une page en tapant son numéro
- Champ « numéro de page » dans la barre d'état, avec ◀ ▶ et le nombre total de pages
- Ctrl+G pour y accéder ; Entrée pour aller à la page ; au-delà du total, la dernière page s'affiche
- Fonctionne en défilement continu comme en affichage page par page

## [1.11.1] — Préparation de la signature de code
- Signature SignPath des exécutables Windows prête à l'emploi (application, elevate.exe, désinstalleur,
  installateur ; approbation manuelle de chaque demande), activée dès que les secrets SignPath sont configurés
- Empreintes SHA-256 des fichiers Windows publiées avec chaque version
- Politique de signature (CODE_SIGNING.md), confidentialité (PRIVACY.md), guide docs/SIGNATURE-WINDOWS.md
- Page « Licence et confidentialité » affichée pendant l'installation
- Préférences : recherche automatique des mises à jour désactivable

## [1.11.0] — Outils de correction, récupération, préférences
- Tampons de correction : ✔ ✘, Vu, Très bien, Bien, À revoir, Insuffisant, Bravo !, Absent, Copie non rendue
  ou tampon personnalisé, posés d'un clic
- Ellipse, trait et flèche (Maj : tracé droit)
- En-tête et pied de page : établissement, enseignant, classe, date, « Page n / N »
- Impression : page courante ou intervalle (1-3, 5), 2 ou 4 pages par feuille
- Préférences : nom de l'enseignant (auteur des commentaires), établissement, classe, police par défaut
- Copie de récupération automatique proposée au redémarrage après une coupure de courant
- Correcteur orthographique français et anglais, suggestions au clic droit
- Correctif : documents mêlant portrait et paysage imprimés dans le bon sens

## [1.10.0] — SknEDU-studio, défilement continu, cloud automatique
- Nouveau nom SknEDU-studio et nouveau logo (en-tête, accueil, installateur, raccourcis Bureau et menu Démarrer)
- Défilement continu des pages ; zoom largeur, page entière, 25 à 400 % ; barres latérales automatiques
- Diaporama adapté à la largeur de l'écran, avec zoom
- Panneau des modifications : suppression une à une ou en bloc, texte d'origine rétabli
- Texte ajouté adapté à la police, la taille et la couleur du texte voisin
- Commentaires lisibles dans le logiciel ; copie commentée en lecture seule (commentaires verrouillés)
- Réenregistrement au format d'origine (Word, Excel, PowerPoint, OpenDocument, texte, image)
- Connexion et sauvegarde automatique dans OneDrive, Google Drive ou Dropbox
- Correctifs : info-bulles conservées après application des droits ; outils bloqués en lecture seule

## [1.9.0] — Onglet Classe, paragraphes, macOS et Linux
- Accueil : barre latérale en icônes, instructions dans les info-bulles
- Modification de paragraphes entiers, recomposés dans leur largeur d'origine ; miniatures chargées à la demande
- Onglet Classe : correction de copies assistée, évaluations différenciées (export Moodle GIFT), publipostage,
  version DYS et lecture à voix haute, classe connectée par QR code, version bilingue, équations LaTeX
- Diaporama interactif (stylo, tableau blanc, minuteur, mode présentateur) ; IA hors ligne guidée
- Interface en anglais ; accessibilité (ARIA, focus visible, animations réduites)
- Versions macOS (dmg/zip, Intel et Apple Silicon) et Linux (AppImage) ; paquet allégé

## [1.8.0] — Open core : éditions, licences, mentions légales
- Éditions Communauté (gratuite, complète, AGPL), Enseignant et Établissement (licence signée, vérifiée hors ligne)
- Licence par compte ou pour tout le PC ; nom de l'établissement dans l'application et les modèles
- À propos : licence AGPL, code source, politique de marque, licences des composants tiers
- TRADEMARK.md, CONTRIBUTING.md

## [1.7.0] — Accueil, onglets de documents, ruban automatique, diaporama
- Nouveau nom SknEDUpdf-studio (réglages, clés IA et administration conservés)
- Onglet Accueil : démarrer, modèles (Seyès, petits carreaux, évaluation, fiche d'exercices), fichiers récents
- Plusieurs documents en onglets dans la même fenêtre (Ctrl+T / Ctrl+W / Ctrl+Tab)
- Ruban épinglé ou masqué automatiquement (Ctrl+F1) ; barre d'accès rapide personnalisable
- Diaporama plein écran (F5 / Maj+F5) : écran noir ou blanc, pointeur laser

## [1.6.0] — Nouvelles couleurs
- Thème bleu marine #001871 et or #F1B434, dégradé en vagues signature
- Palette appliquée à toute l'interface et à la console d'administration ; nouvelle icône

## [1.5.1] — Confiance Windows, mises à jour vérifiées, affichage adaptatif
*(reprend la 1.5.0, non publiée : l'auto-test de publication l'avait bloquée)*
- PDF.js 6.5 (deux failles d'exécution de code corrigées) ; 0 vulnérabilité connue dans les dépendances
- Fenêtre adaptée à l'écran au démarrage, taille mémorisée ; affichage de 800×600 à la 4K, mise à l'échelle 125-200 %
- LibreOffice compatible avec les noms d'utilisateur accentués
- Journal des mises à jour ; publication conditionnée à l'audit et à l'auto-test complet
- CodeQL, Dependabot, SECURITY.md

## [1.4.0] — Assistant IA et application allégée
- Assistant IA : Claude, ChatGPT, Gemini, Mistral ou IA locale (Ollama), avec votre clé API
- Actions pour l'enseignant : résumé, QCM, exercices, simplification, correction, traduction, grille, plan de séance
- Abonnements grand public utilisables par le navigateur
- Clés API chiffrées par Windows ; IA désactivable par l'administrateur
- Installation plus légère (environ 90 Mo de moins)

## [1.3.0] — Conversions Office, cloud, administration
- PDF → Word, Excel, PowerPoint sans logiciel supplémentaire ; DOC, ODT, RTF, HTML, XLS, ODS, CSV, PPT, ODP avec LibreOffice
- Tableaux du PDF reconstitués en cellules Excel
- Conversion d'un fichier Office vers un autre format Office ou PDF
- Enregistrer et ouvrir dans OneDrive, Google Drive, Dropbox, iCloud, Box, Nextcloud
- Administration : droits par utilisateur et par poste, journal d'activité, notifications Windows et téléphone

## [1.2.0] — Audit complet et nouvelles fonctions
- Sécurité : Electron 45, interface isolée, PDF.js sans exécution de code
- Fidélité : signets, liens, propriétés, pièces jointes et formulaires conservés ; texte corrigé réellement supprimé
- Rechercher / remplacer, impression, commentaires, filigrane, rognage, réduction de taille, signature par certificat
- PDF → Word et PowerPoint ; photos HEIC, XPS, fichiers Office protégés ; 5 langues d'OCR de plus

## [1.1.0] — Polices fidèles, PDF protégés, signature, formulaires
- Texte réécrit dans la police, la taille et la couleur d'origine ; tous les alphabets
- PDF protégés : mot de passe, levée des restrictions, réparation ; copie numérisée modifiable par OCR
- Protection AES-256 avec autorisations ; signature manuscrite ; formulaires ; comparaison de documents
- Nouveaux formats : EPUB, MOBI, FB2, CBZ, TIFF, SVG, HTML

## [1.0.1] — Première version publiée
- Éditeur PDF hors ligne pour l'enseignement : créer, modifier, organiser les pages, scanner, OCR, convertir
- Mises à jour automatiques
