# Helix

Clinical cohort builder for the Dumroo hackathon. Use only the supplied synthetic Coherent archive and test data derived from it.

## Run on your computer

Use Node 22.14 or later and Corepack. Run commands from the repository root. The first terminal runs a PostgreSQL server bound to 127.0.0.1 on port 5449. Leave it open.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm db:local
```

In another terminal, import the folder containing the four CSVs. The original ZIP works too. Replace `./data` with its path. The importer replaces the four clinical tables in the `helix` schema on success. Run it only on a dedicated database.

```sh
corepack pnpm pipeline --input ./data
corepack pnpm dev
```

Open [localhost:3000](http://localhost:3000). A later session only needs the database and development server. If Turbo cannot find pnpm on the PATH, run `corepack enable --install-directory node_modules/.bin pnpm` once, or use `corepack pnpm --filter web dev` directly.

The local database and two random keys live in `.local/`. Keep this folder private. Keep the patient key stable across imports to get the same pseudonyms. Keep all data, keys and environment files out of submissions.

## Docker CLI

With Docker running and `patients.csv`, `conditions.csv`, `medications.csv` and `observations.csv` in `./data`, run the following command.

```sh
docker compose run --rm --build pipeline --input /data
```

To mount another folder, set `DATA_DIR` to its absolute path first. The folder mounts read-only. For a ZIP inside it, use `--input /data/your-file.zip`. Compose provisions its own PostgreSQL database, generates keys inside a Docker volume and prints an import report and the research result. This database is independent of the local development database. Stop the service with `docker compose down`.

## Explore

1. Open **Workspace** and run **Diabetes & metformin**. Select nodes to change their values. Toolbar toggles add and remove conditions. Save stores a query in this browser.
2. Expand **How we counted** in the results to see what each condition checks and how many patients qualify so far. **All** removes patients who fail a rule. **Any** adds only new matches. Changing the filters clears the explanation until you run the query again.
3. Try **All patients**, add a lab, then adjust the threshold. Lab charts use the highest qualifying measurement per patient. Empty cells are omitted and distributions with small groups are withheld.
4. **Data quality** shows the latest committed run. **Docs** covers age, date and privacy rules.
5. Open **Try invalid queries** in Workspace. Run the four checks to see three API rejections and a valid query that can trigger small-group suppression. These checks leave the current query unchanged.

### Small website demo

Use `corepack pnpm pipeline --sample` with a dedicated empty database. This generates 180 invented patients and related events using the challenge file layouts and the editor's clinical vocabulary. It reads no archive or existing patient rows. It refuses to replace an existing Helix schema. The optional `--newOnly` flag gives the same protection to a normal `--input` import.

For a hosted sample, supply the direct owner `DATABASE_URL` and a separate persistent `PATIENT_KEY` to the importer only. Use the pooled read-only `DATABASE_URL` on the web server. Keep the full dataset local. Overview, Workspace and Data quality label the generated sample. Run the full import locally for the challenge answer.

To preview the hosted sample separately from local development, keep only the pooled reader URL as `DATABASE_URL` in the ignored file `.local/neon-web.env`. Run `corepack pnpm build` from the repository root. Then run this command from `apps/web` in a terminal with no existing `DATABASE_URL` variable.

```sh
node --env-file=../../.local/neon-web.env node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100
```

Open [the sample workspace](http://127.0.0.1:3100/workspace). To run the browser tests against this preview, set `HELIX_TEST_URL=http://127.0.0.1:3100` before running `corepack pnpm test:e2e` from the root.

### Run the short demo

After importing the data, run `corepack pnpm demo`. It explains the current research result step by step, then uses a separate in-memory example to demonstrate stable pseudonyms, five rejected rows, a blocked patient filter and small-group suppression. It leaves the database unchanged and exits with an error if a check fails. The web server is optional.

## Code map

| Location | Purpose |
| --- | --- |
| `apps/web/app` | Next.js pages, visual editor and POST /api/query |
| `apps/cli/src/main.ts` | CSV and ZIP input, row fingerprints, pseudonyms, transactional writes |
| `packages/pipeline` | Import normalization and validation rules |
| `packages/shared` | Clinical filter choices, query schema and templates |
| `packages/query-engine` | Parameterized cohort SQL, aggregate results and step explanations |
| `packages/privacy` | Minimum count and secondary suppression |
| `packages/database` | Drizzle connection, six-table schema and indexes |

To extend the filter menu, review the source vocabulary, add entries to `packages/shared/src/index.ts` and check units or generic drug handling in `packages/pipeline`. The editor allows one condition per category and a single AND or OR group. Medication anchors age and timing. Without a drug, age uses the latest start or observation date in the dataset. No date shifting is applied.

## Tests and build

```sh
corepack pnpm check
corepack pnpm test
corepack pnpm build
```

Set `TEST_POSTGRES=1` with the local database running to include the PostgreSQL boundary test. In PowerShell run `$env:TEST_POSTGRES='1'` before the test command. The boundary test uses temporary tables. When `DATABASE_URL` is unset, the import test creates and removes its own randomly named database on the local development server. It imports modified CSVs, reruns with the same and different keys and checks rollback after an invalid file.

With the full dataset imported, run `corepack pnpm verify` to compare an independent SQL count with the application, reconcile all row totals and rejection logs, and time the templates. This check reads the audit tables and needs the importer’s database permissions.

For browser tests, start the web server on localhost port 3000 with the original dataset available. Install Chromium once with `corepack pnpm exec playwright install chromium`. Then run `corepack pnpm test:e2e`. The tests use isolated browser profiles, save screenshots under `.local/browser-tests` and simulate a service outage to check retry behavior. On phones the canvas becomes a touch-friendly list of the same conditions.

## External PostgreSQL and hosting

For the CLI, supply `DATABASE_URL` for a dedicated writable PostgreSQL database and a persistent secret `PATIENT_KEY` of at least 32 random characters through the process environment. Use a private connection with TLS for a remote database. Import locally first. For the Next.js app, supply a separate read-only `DATABASE_URL` with usage on the `helix` schema and select access to the four clinical tables and `pipeline_runs`. Do not put the patient key in the web environment. The web root is `apps/web` and requires the workspace packages at build time.

The request limiter is per server process. Before publishing at scale, use a shared limit across instances. Query counts below 10 and counts that would reveal 1–9 excluded patients are withheld. A distribution is also hidden if a populated group has fewer than 10 members. Suppression does not prevent inference across overlapping queries. See [Design and AI log](docs/design.md).

Source data from [MITRE Coherent Data Set](https://registry.opendata.aws/synthea-coherent-data/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The pipeline normalizes, deduplicates and pseudonymizes the supplied synthetic extract.
