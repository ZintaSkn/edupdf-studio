-- Contenus modifiables du site (espace admin). Textes en français, anglais facultatif.
CREATE TABLE elements (
  id TEXT PRIMARY KEY, section TEXT NOT NULL, type TEXT NOT NULL, statut TEXT NOT NULL DEFAULT 'brouillon', ordre INTEGER NOT NULL DEFAULT 0,
  vedette INTEGER NOT NULL DEFAULT 0, famille TEXT NOT NULL DEFAULT '', titre_fr TEXT NOT NULL, titre_en TEXT NOT NULL DEFAULT '',
  texte_fr TEXT NOT NULL DEFAULT '', texte_en TEXT NOT NULL DEFAULT '', prix INTEGER, prix_promo INTEGER, unite_fr TEXT NOT NULL DEFAULT '',
  unite_en TEXT NOT NULL DEFAULT '', dispo INTEGER NOT NULL DEFAULT 1, medias TEXT NOT NULL DEFAULT '[]', lien TEXT NOT NULL DEFAULT '',
  youtube TEXT NOT NULL DEFAULT '', debut TEXT NOT NULL DEFAULT '', fin TEXT NOT NULL DEFAULT '',
  cree_le INTEGER NOT NULL, modifie_le INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE INDEX elements_publies ON elements(statut, section, ordre);
CREATE TABLE medias (
  id TEXT PRIMARY KEY, genre TEXT NOT NULL, nom TEXT NOT NULL, ext TEXT NOT NULL, tailles TEXT NOT NULL DEFAULT '[]', largeur INTEGER NOT NULL DEFAULT 0,
  hauteur INTEGER NOT NULL DEFAULT 0, octets INTEGER NOT NULL DEFAULT 0, alt_fr TEXT NOT NULL DEFAULT '', alt_en TEXT NOT NULL DEFAULT '',
  pret INTEGER NOT NULL DEFAULT 0, archive INTEGER NOT NULL DEFAULT 0, cree_le INTEGER NOT NULL);
-- empreinte : adresse IP hachée avec un sel, effacée après 2 jours (limite les envois en série)
CREATE TABLE commentaires (
  id TEXT PRIMARY KEY, section TEXT NOT NULL, nom TEXT NOT NULL, texte TEXT NOT NULL, langue TEXT NOT NULL DEFAULT 'fr', statut TEXT NOT NULL DEFAULT 'attente',
  reponse TEXT NOT NULL DEFAULT '', repondu_le INTEGER, cree_le INTEGER NOT NULL, empreinte TEXT);
CREATE INDEX commentaires_section ON commentaires(statut, section, cree_le);
CREATE TABLE reglages (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL, modifie_le INTEGER NOT NULL);
CREATE TABLE journal (id INTEGER PRIMARY KEY AUTOINCREMENT, le INTEGER NOT NULL, qui TEXT NOT NULL, action TEXT NOT NULL, cible TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '');
