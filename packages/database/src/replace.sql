-- Rebuild the secondary indexes in bulk after a successful load.
-- Patient primary key and foreign keys remain enforced throughout the transaction.
TRUNCATE helix.observations, helix.medications, helix.conditions, helix.patients;
DROP INDEX IF EXISTS helix.conditions_by_code, helix.medications_by_name,
  helix.medications_combined, helix.observations_by_code, helix.lab_measurements;
