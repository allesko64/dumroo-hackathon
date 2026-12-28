CREATE INDEX conditions_by_code ON helix.conditions(code,patient);
CREATE INDEX medications_by_name ON helix.medications(drug,patient,day);
CREATE INDEX medications_combined ON helix.medications USING gin (string_to_array(drug,' / ')) WHERE drug LIKE '% / %';
CREATE INDEX lab_measurements ON helix.observations(code,patient,day) INCLUDE(result,unit) WHERE result IS NOT NULL;
ANALYZE helix.patients;
ANALYZE helix.conditions;
ANALYZE helix.medications;
ANALYZE helix.observations;
