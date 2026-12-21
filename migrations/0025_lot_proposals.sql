CREATE TABLE lot_proposals (
  id TEXT PRIMARY KEY,
  residence_id TEXT NOT NULL REFERENCES residences(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  building_id TEXT NOT NULL REFERENCES buildings(id),
  building_name TEXT NOT NULL,
  number TEXT NOT NULL COLLATE NOCASE,
  floor TEXT NOT NULL,
  type TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','replaced')),
  decided_at TEXT,
  replaced_by TEXT,
  lot_id TEXT UNIQUE REFERENCES lots(id) DEFERRABLE INITIALLY DEFERRED,
  CHECK((state='approved')=(lot_id IS NOT NULL)),
  CHECK((state='pending')=(decided_at IS NULL))
);
CREATE UNIQUE INDEX lot_proposals_number ON lot_proposals(residence_id,author_id,number) WHERE state='pending';
CREATE INDEX lot_proposals_resume ON lot_proposals(residence_id,author_id,state,created_at);
CREATE INDEX history_lot_author ON history(residence_id,actor_id,action);
CREATE TRIGGER sync_lot_proposals_insert AFTER INSERT ON lot_proposals BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_lot_proposals_update AFTER UPDATE ON lot_proposals BEGIN
  UPDATE residence_sync SET version=version+1 WHERE residence_id=NEW.residence_id;
END;
CREATE TRIGGER sync_lot_proposals_delete AFTER DELETE ON lot_proposals BEGIN
  UPDATE residence_sync SET version=version+1 WHERE residence_id=OLD.residence_id;
END;

ALTER TABLE users ADD COLUMN lot_learning_after INTEGER NOT NULL DEFAULT 0;
