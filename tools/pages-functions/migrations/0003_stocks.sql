-- Stocks des produits physiques. Le stock n'est jamais saisi : il résulte des mouvements, qui ne se modifient ni ne s'effacent.
CREATE TABLE stock_articles (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, nom TEXT NOT NULL, rayon TEXT NOT NULL, famille TEXT NOT NULL DEFAULT '', unite TEXT NOT NULL DEFAULT '',
  code_barres TEXT NOT NULL DEFAULT '', prix INTEGER, seuil INTEGER NOT NULL DEFAULT 5, delai INTEGER NOT NULL DEFAULT 7, fournisseur TEXT NOT NULL DEFAULT '', fournisseur_tel TEXT NOT NULL DEFAULT '',
  emplacement TEXT NOT NULL DEFAULT '', element_id TEXT NOT NULL DEFAULT '', actif INTEGER NOT NULL DEFAULT 1, exemple INTEGER NOT NULL DEFAULT 0,
  cree_le INTEGER NOT NULL, modifie_le INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE UNIQUE INDEX stock_vitrine ON stock_articles(element_id) WHERE element_id <> '';
CREATE UNIQUE INDEX stock_barres ON stock_articles(code_barres) WHERE code_barres <> '';
CREATE TABLE stock_lots (
  id TEXT PRIMARY KEY, article TEXT NOT NULL REFERENCES stock_articles(id), numero TEXT NOT NULL DEFAULT '', peremption TEXT NOT NULL DEFAULT '',
  cout INTEGER, restant INTEGER NOT NULL DEFAULT 0 CHECK (restant >= 0), recu_le INTEGER NOT NULL);
CREATE INDEX stock_lots_article ON stock_lots(article);
CREATE TABLE stock_mouvements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, le INTEGER NOT NULL, qui TEXT NOT NULL, article TEXT NOT NULL REFERENCES stock_articles(id), lot TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL, qte INTEGER NOT NULL, motif TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '');
CREATE INDEX stock_mouvements_article ON stock_mouvements(article, le);
CREATE INDEX stock_mouvements_ref ON stock_mouvements(ref) WHERE ref <> '';
CREATE TRIGGER stock_appliquer AFTER INSERT ON stock_mouvements BEGIN
  UPDATE stock_lots SET restant = restant + NEW.qte WHERE id = NEW.lot;
END;
CREATE TRIGGER stock_fige AFTER UPDATE ON stock_mouvements BEGIN
  SELECT RAISE(ABORT, 'mouvement non modifiable');
END;
CREATE TRIGGER stock_garde BEFORE DELETE ON stock_mouvements WHEN (SELECT exemple FROM stock_articles WHERE id = OLD.article) = 0 BEGIN
  SELECT RAISE(ABORT, 'mouvement non effaçable');
END;
-- Produits du stock choisis à la main pour une commande : [{"article":"…","qte":2}]
ALTER TABLE commandes ADD COLUMN stock TEXT NOT NULL DEFAULT '[]';
