-- Demo gym: when its data was last rebuilt.
-- The demo gym is wiped and reseeded on a schedule (see services/demoGym.ts);
-- this one row is the clock the scheduler reads. Nothing else depends on it.
CREATE TABLE IF NOT EXISTS demo_state (
  id TEXT PRIMARY KEY,
  last_reset_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
