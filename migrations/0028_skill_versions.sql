CREATE TABLE skill_observations (
  id TEXT PRIMARY KEY,
  residence_id TEXT NOT NULL REFERENCES residences(id),
  skill TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK(action IN ('approved','rejected','corrected','recorded')),
  kind TEXT NOT NULL CHECK(kind IN ('in','out','count')),
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX skill_observations_recent ON skill_observations(residence_id,skill);
CREATE TRIGGER sync_skill_observations_insert AFTER INSERT ON skill_observations BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_skill_observations_update AFTER UPDATE ON skill_observations BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_skill_observations_delete AFTER DELETE ON skill_observations BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(OLD.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TABLE skill_revisions (
  id TEXT PRIMARY KEY,
  residence_id TEXT NOT NULL REFERENCES residences(id),
  skill TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version >= 2),
  status TEXT NOT NULL CHECK(status IN ('proposed','published','rejected')),
  content TEXT NOT NULL,
  summary TEXT NOT NULL,
  based_on_version INTEGER NOT NULL CHECK(based_on_version >= 1),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  decided_by TEXT REFERENCES users(id),
  decided_at TEXT,
  UNIQUE(residence_id, skill, version),
  CHECK((status = 'proposed') = (decided_by IS NULL AND decided_at IS NULL))
);
CREATE UNIQUE INDEX skill_revision_pending ON skill_revisions(residence_id,skill) WHERE status='proposed';
CREATE INDEX skill_revision_latest ON skill_revisions(residence_id,skill,status,version DESC);
CREATE TRIGGER sync_skill_revisions_insert AFTER INSERT ON skill_revisions BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_skill_revisions_update AFTER UPDATE ON skill_revisions BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(NEW.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
CREATE TRIGGER sync_skill_revisions_delete AFTER DELETE ON skill_revisions BEGIN
  INSERT INTO residence_sync(residence_id,version) VALUES(OLD.residence_id,1) ON CONFLICT(residence_id) DO UPDATE SET version=version+1;
END;
