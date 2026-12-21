CREATE TABLE stock_notifications (
  id TEXT PRIMARY KEY,
  residence_id TEXT NOT NULL REFERENCES residences(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  proposal_id TEXT NOT NULL REFERENCES stock_proposals(id),
  day TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT,
  UNIQUE(user_id, proposal_id)
);
CREATE INDEX stock_notifications_user ON stock_notifications(user_id, read_at, created_at DESC);
CREATE TRIGGER sync_stock_notifications_insert AFTER INSERT ON stock_notifications BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_stock_notifications_update AFTER UPDATE ON stock_notifications BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_stock_notifications_delete AFTER DELETE ON stock_notifications BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(OLD.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
