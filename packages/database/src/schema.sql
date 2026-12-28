CREATE SCHEMA IF NOT EXISTS helix;
CREATE TABLE IF NOT EXISTS helix.pipeline_runs (
  id bigserial PRIMARY KEY, created_at timestamptz DEFAULT now(), summary jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS helix.rejection_logs (
  run_id bigint NOT NULL REFERENCES helix.pipeline_runs, source text NOT NULL,
  record int NOT NULL, reason text NOT NULL
);
CREATE TABLE IF NOT EXISTS helix.patients (
  id text PRIMARY KEY, birth date NOT NULL, gender text
);
CREATE TABLE IF NOT EXISTS helix.conditions (
  patient text NOT NULL REFERENCES helix.patients, day date NOT NULL, stop date, code text NOT NULL
);
CREATE TABLE IF NOT EXISTS helix.medications (
  patient text NOT NULL REFERENCES helix.patients, day date NOT NULL, stop date,
  code text NOT NULL, drug text NOT NULL
);
CREATE TABLE IF NOT EXISTS helix.observations (
  patient text NOT NULL REFERENCES helix.patients, day date NOT NULL,
  code text NOT NULL, result double precision, unit text, category text
);
