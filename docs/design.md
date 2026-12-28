# Helix · Design and AI log

## How the count works

The CLI streams the four synthetic files, imports patients first and uses PostgreSQL COPY inside a single transaction. It rebuilds secondary indexes after the last batch and refreshes planner statistics before commit. Invalid file structure or a database failure rolls back the replacement. Each removed row in a successful import gets a run ID, file, record number and reason. The web app reads aggregate results.

The reference cohort requires diabetes (SNOMED 44054006) at any time. Compare the first metformin start to the birth date in completed years. Require at least 18, then a strictly later calendar day with HbA1c (LOINC 4548-4) above 5.7%. Group by patient before counting. The supplied archive produced 66 matches in PostgreSQL and in an independent direct CSV check.

## Why explain the count?

A single total can hide a timing mistake or a filter that changed nothing. **How we counted** follows the editor order from diagnosis through medication, age and lab. PostgreSQL evaluates active rules once per patient. One statement counts each successive intersection (All) or union (Any) and computes the final charts. On the supplied data, 382 patients had diabetes, 215 also received metformin, all 215 were adults at their first prescription and 66 had a qualifying later test.

The query API returns plain-language rules and cumulative counts under `explanation`. An unsafe final cohort returns only `{ "suppressed": true }`. If an intermediate count, its complement or a nonzero change would expose a group below ten, all intermediate counts become `null`. The client then omits the changes and bars. This protects comparisons within the sequence. Separate queries can still overlap.

## Input decisions

- Keep written dates before any timezone conversion. Reject impossible dates and stops preceding starts. Keep blank optional stops as null.
- Fingerprint all source fields within each file. Two tests with different times or encounters remain distinct even when projected onto the same calendar day. Skip unknown patients, unusable keys and missing measurements.
- Normalize drug descriptions with a dataset-specific dictionary and strength removal. Retain RxNorm codes. Convert globulin g/dL to g/L, unify selected enzyme unit spellings and accept the abbreviated filtration unit only for the description explicitly naming the 1.73 m² basis. For other tests, enforce the first observed unit, including blank for unitless results. Extend these rules after reviewing new codes.
- Of 1,891,032 input records, the final run removed 1,249 duplicate observations and 70 prescriptions with invalid end dates. Per-rule counters can overlap.

## Privacy and scope

The Neon demo uses 180 invented patients generated from the challenge file layout and clinical vocabulary. It reads no source archive. The full research answer comes from the separate local import. The workspace sends three invalid queries and a small-cohort check to the same API used by the editor, keeping validation errors distinct from withheld results and service failures.

A keyed HMAC links rows. Names, source patient IDs, addresses and encounter identifiers stay outside research storage. The public API only accepts structured filters. Counts below ten and results excluding one to nine patients return a suppression flag. One small cell hides its whole chart. History-based differencing remains possible. A production gate would track equivalent cohorts across sessions, block comparisons with differences below ten and audit repeated attempts. Public access is intended only for synthetic data.

Scope is one filter per category and one logical group. Guided connections keep the query readable. Date shifting and arbitrary query text were left out to keep date semantics testable.

## AI log

Codex assisted with planning, implementation, tests and the independent archive check. Image generation produced the original glass helix. The first unit rule flagged 14,640 filtration measurements. Reviewing their descriptions revealed the missing basis, so the rule was narrowed to that exact case and tested against an ambiguous unit. The rerun retained those records without changing the cohort. Browser tests revealed that clearing a numeric field silently set it to zero. Blank or invalid numbers now block execution. A separate SQL query verified the count and a modified dataset tested repeat imports, key rotation and rollback. The team chose TypeScript for the web app and CLI. The CLI runs the import pipeline, and the website shows the resulting data quality report.
