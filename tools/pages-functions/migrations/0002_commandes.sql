-- Registre des commandes : ce que le client demande, ce que le vendeur a vérifié. Aucune clé de licence n'y est gardée.
CREATE TABLE commandes (
  ref TEXT PRIMARY KEY, origine TEXT NOT NULL, statut TEXT NOT NULL DEFAULT 'recue', nom TEXT NOT NULL DEFAULT '', org TEXT NOT NULL DEFAULT '',
  tel TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', ville TEXT NOT NULL DEFAULT '', reception TEXT NOT NULL DEFAULT '', remarque TEXT NOT NULL DEFAULT '',
  articles TEXT NOT NULL DEFAULT '[]', total INTEGER NOT NULL DEFAULT 0, devis INTEGER NOT NULL DEFAULT 0, postes TEXT NOT NULL DEFAULT '[]', code TEXT NOT NULL DEFAULT '',
  canal TEXT NOT NULL DEFAULT '', declare TEXT NOT NULL DEFAULT '', montant INTEGER, moyen TEXT NOT NULL DEFAULT '', transaction_ref TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  cree_le INTEGER NOT NULL, modifie_le INTEGER NOT NULL, payee_le INTEGER, livree_le INTEGER, version INTEGER NOT NULL DEFAULT 1, empreinte TEXT);
CREATE INDEX commandes_statut ON commandes(statut, cree_le);
