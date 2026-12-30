-- Alertes par e-mail : 0 = pas encore signalé au vendeur. Ce qui existe déjà n'est pas signalé après coup.
ALTER TABLE commandes ADD COLUMN alerte INTEGER NOT NULL DEFAULT 0;
ALTER TABLE commentaires ADD COLUMN alerte INTEGER NOT NULL DEFAULT 0;
UPDATE commandes SET alerte = 1;
UPDATE commentaires SET alerte = 1;
CREATE INDEX commandes_alerte ON commandes(cree_le) WHERE alerte = 0;
CREATE INDEX commentaires_alerte ON commentaires(cree_le) WHERE alerte = 0;
