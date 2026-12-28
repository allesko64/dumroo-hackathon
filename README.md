[https://dumroo-hackathon-teal.vercel.app/](https://dumroo-hackathon-teal.vercel.app/)

# Helix

Helix lets researchers build a patient cohort visually, see how each filter changes the count, and inspect why the query API rejects or withholds a result.

The [live workspace](https://dumroo-hackathon-teal.vercel.app/workspace) uses **180 generated patients**. To reproduce the Dumroo hackathon answer, run Helix locally with the supplied **3,539-patient Coherent dataset**. Both datasets are synthetic.

## Run on your computer

Use Git, Node.js 22.14 or later, and Corepack. The local setup starts PostgreSQL for you. Leave `DATABASE_URL` and `PATIENT_KEY` unset so the app uses the local database and generates its own keys.

### 1. Install and start PostgreSQL

In your first terminal, run these commands from the directory where you want to clone the repository.

```sh
git clone https://github.com/allesko64/dumroo-hackathon.git
cd dumroo-hackathon
corepack pnpm install --frozen-lockfile
corepack pnpm db:local
```

Keep this terminal open. Wait for PostgreSQL to start on `127.0.0.1:5449`.

### 2. Import one dataset

Open a second terminal **in the cloned repository**. Choose one of the following commands for a fresh database.

**To reproduce the hackathon result**, download the four-file ZIP from the challenge brief and place it next to the cloned repository. The data is distributed separately.

```sh
corepack pnpm pipeline --input "../coherent-clinical-data-csv.zip" --newOnly
```

For extracted files, use `corepack pnpm pipeline --input ./data --newOnly` with `patients.csv`, `conditions.csv`, `medications.csv` and `observations.csv` in `./data`.

**To try the website without downloading the archive**, generate the same small dataset used by the public demo.

```sh
corepack pnpm pipeline --sample
```

Both `--newOnly` and `--sample` stop if the `helix` schema already exists. To intentionally replace the clinical data, run the `--input` command without `--newOnly` on a dedicated database. A failed import rolls back the changes.

### 3. Start the website

In the second terminal, run the command below after the import finishes.

```sh
corepack pnpm --filter web dev
```

Open [localhost:3000/workspace](http://localhost:3000/workspace), select **Diabetes & metformin**, and click **Run query**. On subsequent starts, run only `corepack pnpm db:local` and `corepack pnpm --filter web dev` in separate terminals.

<details>
<summary><strong>Run the demo and verify the results from the terminal</strong></summary>

With PostgreSQL running and a dataset imported, run these commands from the repository root. The website can be offline.

```sh
corepack pnpm demo
corepack pnpm verify
```

The demo explains the count and runs bad-input checks in memory. Verification uses an independent SQL query, reconciles accepted and rejected rows, checks lab units and times the templates. It needs access to the import audit tables.

</details>

<details>
<summary><strong>Run just the import and research query with Docker</strong></summary>

Place the four CSVs in `./data` or set `DATA_DIR` to their folder. With Docker running, execute this command from the repository root.

```sh
docker compose run --rm --build pipeline --input /data
```

Docker mounts the folder read-only, runs the importer and prints the result. It uses a separate PostgreSQL database and key volume. A repeat import replaces the clinical tables in that database. Run `docker compose down` to stop the service.

</details>

<details>
<summary><strong>Run the tests and production build</strong></summary>

```sh
corepack pnpm check
corepack pnpm test
corepack pnpm build
```

To include database tests, start local PostgreSQL, leave `DATABASE_URL` unset and set `TEST_POSTGRES=1` before running the tests. In PowerShell, use `$env:TEST_POSTGRES = '1'`. These tests use temporary tables and isolated databases.

For browser tests, start the website on port 3000, then run the following in another terminal. Set `HELIX_TEST_URL` to test a different local preview.

```sh
corepack pnpm exec playwright install chromium
corepack pnpm test:e2e
```

</details>

## Architecture

Helix is a TypeScript monorepo managed with pnpm and Turborepo. The CLI writes a dataset once. The Next.js website queries it on demand, so the importer can stop as soon as the load finishes.

```mermaid
flowchart TB
    subgraph Ingestion["Import a dataset"]
        A["Coherent ZIP or CSV folder"] --> C["TypeScript CLI"]
        B["Generated sample"] --> C
        C --> D["Validate, normalize and pseudonymize"]
    end
    subgraph Research["Build a cohort"]
        E["Visual query editor"] -->|POST /api/query| F["Validate filters with Zod"]
        F --> G["Build parameterized SQL with Drizzle"]
    end
    D -->|One transaction| H[("PostgreSQL")]
    G -->|Read query| H
    H -->|Grouped counts| I["Apply privacy rules"]
    H -->|Import summary| J["Overview and data quality"]
    I -->|Safe to show| K["Count, explanation and charts"]
    I -->|Small group| L["Result withheld"]
```

| Component | Responsibility |
| --- | --- |
| [CLI](apps/cli/src) | Reads the input files or generates the demo. Imports patients first, assigns stable pseudonyms with HMAC-SHA256 and streams cleaned rows into PostgreSQL using `COPY`. |
| [Pipeline](packages/pipeline/src) | Validates patient references, preserves written calendar dates, standardizes drug names and lab units, and records why a row was removed. |
| [Database](packages/database/src) | Holds four clinical tables, import summaries in `pipeline_runs` and per-row audit entries in `rejection_logs`. |
| [Shared definitions](packages/shared/src) | Keeps available diagnoses, medications, lab thresholds, query templates and validation rules consistent across the editor and API. |
| [Web app](apps/web/app) | Uses React Flow for visual filters, saves queries in the browser and serves the `POST /api/query` endpoint. |
| [Query engine](packages/query-engine/src) | Evaluates each rule once per patient. One SQL statement computes cumulative counts, the final total and chart groups. |
| [Privacy](packages/privacy/src) | Withholds small cohorts and hides chart or intermediate counts that would expose a small group by subtraction. |

### Local and hosted data stay separate

The local CLI and website use PostgreSQL on your computer. The public site runs on Vercel from `apps/web` and reads the generated sample from Neon. The sample generator reads no patient files.

For a separate hosted installation, give the importer a direct writable `DATABASE_URL` and a persistent random `PATIENT_KEY` of at least 32 characters. Give the website only a pooled, read-only `DATABASE_URL` with access to the four clinical tables and `pipeline_runs`. Keep the patient key, rejection logs, `.local/` folder and environment files private.

## What sets Helix apart

### You can trace the answer back to each rule

The challenge asks how many patients had type 2 diabetes, were at least 18 when they first started metformin, and later had an HbA1c result above 5.7%. **How we counted** shows the patients remaining after each condition.

| Cumulative step | Full local dataset | Generated website demo |
| --- | ---: | ---: |
| All patients | 3,539 | 180 |
| Type 2 diabetes on any date | 382 | 96 |
| Also prescribed metformin | 215 | 80 |
| Age 18 or older at the first prescription | 215 | 64 |
| HbA1c above 5.7% on a later calendar day | **66** | **48** |

The age rule leaves the original cohort unchanged because all 215 patients were already adults at their first prescription. It removes 16 patients in the generated sample.

Both runs use the [same query definition](packages/shared/src/index.ts). The diagnosis is SNOMED `44054006` and the HbA1c test is LOINC `4548-4`. The comparison uses calendar dates as written in the files. A same-day test or a result exactly equal to 5.7% does not qualify.

Switch from **All** to **Any** to see how many new patients each condition adds. Each patient counts once, even with multiple prescriptions or qualifying tests.

### You can test the safeguards yourself

Open **Try invalid queries** in the [workspace](https://dumroo-hackathon-teal.vercel.app/workspace). It sends four requests to the same API used by the editor and leaves your current query intact.

| Example | Response |
| --- | --- |
| Look up a patient by ID | Rejected. The API accepts clinical filters only. |
| Set the minimum age to −5 | Rejected. Age must be a whole number from 0 to 120. |
| Request a lab after the first dose without selecting a drug | Rejected. There is no prescription date to compare against. |
| Raise the minimum age in the diabetes query to 80 | Valid query. The count is withheld on both demo and challenge data. |

Helix withholds results when fewer than 10 patients match or when only 1–9 patients are excluded. It also hides an entire chart if one populated group is too small and masks intermediate counts if two steps could reveal a small group. Comparing separate, overlapping queries remains a limitation. Use synthetic data only.

### You can account for discarded records

The [data quality report](https://dumroo-hackathon-teal.vercel.app/quality) shows accepted and removed rows for the active dataset, grouped by source and rejection reason. On the original archive, the importer read **1,891,032 rows** and rejected 1,249 duplicate observations and 70 prescriptions with invalid end dates. The private audit log records the import, source file, row number and reason for every rejection.

See the [design decisions, limitations and AI log](docs/design.md) and the [website documentation](https://dumroo-hackathon-teal.vercel.app/docs).

Data source · [MITRE Coherent Data Set](https://registry.opendata.aws/synthea-coherent-data/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Helix normalizes, deduplicates and pseudonymizes the supplied synthetic extract.
