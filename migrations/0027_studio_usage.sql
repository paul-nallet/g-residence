CREATE TABLE studio_usage (
  user_id TEXT NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  requests INTEGER NOT NULL CHECK(requests > 0),
  PRIMARY KEY(user_id, day)
);
