CREATE TABLE intervention_proposals (
  id TEXT PRIMARY KEY,
  residence_id TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES users(id),
  work_id TEXT NOT NULL,
  work_version TEXT NOT NULL,
  work_title TEXT NOT NULL,
  supplier_id TEXT,
  supplier TEXT,
  starts_at TEXT NOT NULL,
  duration INTEGER NOT NULL CHECK(duration BETWEEN 5 AND 720),
  report TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','replaced')),
  decided_at TEXT,
  replaced_by TEXT,
  intervention_id TEXT UNIQUE REFERENCES interventions(id) DEFERRABLE INITIALLY DEFERRED,
  CHECK((state='approved')=(intervention_id IS NOT NULL)),
  CHECK((state='pending')=(decided_at IS NULL)),
  FOREIGN KEY(work_id,residence_id) REFERENCES works(id,residence_id),
  FOREIGN KEY(supplier_id,residence_id) REFERENCES suppliers(id,residence_id)
);
CREATE UNIQUE INDEX intervention_pending ON intervention_proposals(residence_id,author_id,work_id) WHERE state='pending';
CREATE INDEX intervention_resume ON intervention_proposals(residence_id,author_id,state,created_at);
CREATE TRIGGER sync_intervention_proposals_insert AFTER INSERT ON intervention_proposals BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_intervention_proposals_update AFTER UPDATE ON intervention_proposals BEGIN
  UPDATE residence_sync SET version=version+1 WHERE residence_id=NEW.residence_id;
END;
CREATE TRIGGER sync_intervention_proposals_delete AFTER DELETE ON intervention_proposals BEGIN
  UPDATE residence_sync SET version=version+1 WHERE residence_id=OLD.residence_id;
END;

ALTER TABLE users ADD COLUMN intervention_learning_after INTEGER NOT NULL DEFAULT 0;
CREATE INDEX interventions_author ON interventions(residence_id,created_by);
