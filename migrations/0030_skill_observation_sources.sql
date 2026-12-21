ALTER TABLE skill_observations ADD COLUMN proposal_id TEXT;
CREATE UNIQUE INDEX skill_observations_proposal ON skill_observations(proposal_id) WHERE proposal_id IS NOT NULL;
CREATE INDEX stock_notifications_proposal ON stock_notifications(proposal_id);
