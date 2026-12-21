CREATE TABLE stock_proposals (
  id TEXT PRIMARY KEY,
  residence_id TEXT NOT NULL REFERENCES residences(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  item_id TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity_before INTEGER NOT NULL,
  quantity_after INTEGER NOT NULL CHECK(quantity_after BETWEEN 0 AND 1000000),
  last_movement TEXT,
  kind TEXT NOT NULL CHECK(kind IN ('in','out','count')),
  quantity INTEGER NOT NULL,
  occurred_on TEXT NOT NULL,
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','replaced')),
  decided_at TEXT,
  replaced_by TEXT,
  movement_id TEXT UNIQUE,
  CHECK((state='approved')=(movement_id IS NOT NULL)),
  CHECK((state='pending')=(decided_at IS NULL)),
  FOREIGN KEY(item_id,residence_id) REFERENCES stock_items(id,residence_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX stock_proposals_item ON stock_proposals(residence_id,author_id,item_id) WHERE state='pending';
CREATE INDEX stock_proposals_resume ON stock_proposals(residence_id,author_id,state,created_at);
CREATE TRIGGER sync_stock_proposals_insert AFTER INSERT ON stock_proposals BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_stock_proposals_update AFTER UPDATE ON stock_proposals BEGIN
  UPDATE residence_sync SET version=version+1 WHERE residence_id=NEW.residence_id;
END;
CREATE TRIGGER sync_stock_proposals_delete AFTER DELETE ON stock_proposals BEGIN
  UPDATE residence_sync SET version=version+1 WHERE residence_id=OLD.residence_id;
END;
