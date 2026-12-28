import Link from 'next/link'
import { LocalSetupLink } from '../../components/local-setup'
import { ArrowRight } from 'lucide-react'
export const metadata = { title: 'Documentation' }
export default function Docs() {
  return (
    <main className="wrap product guide">
      <h1>Documentation</h1>
      <p className="intro">
        Helix uses synthetic data only. A workspace marked “Generated demo dataset” uses invented
        examples based on the Coherent file formats. Its totals differ from the full local import.
      </p>
      <div className="contents" aria-label="Page sections">
        <a href="#build">Build a cohort</a>
        <a href="#explain">Understand a result</a>
        <a href="#checks">Try invalid queries</a>
        <a href="#inspect">Data quality</a>
        <a href="#privacy">Privacy</a>
        <a href="#local">Local setup</a>
      </div>
      <section id="build">
        <h2>Build a cohort</h2>
        <p>
          Open the workspace and choose a template. Select a node to edit it, or add and remove
          conditions with the toolbar. Connections update automatically. Choose All to require every
          condition or Any to take their union. Each patient counts once.
        </p>
        <p>
          The diabetes template checks SNOMED 44054006 on any date. It requires age 18 or older at the
          first metformin prescription and at least one HbA1c result (LOINC 4548-4) above 5.7% on a later
          calendar day. Same-day tests do not qualify.
        </p>
        <p>
          Age uses the first selected prescription, or the last date in the dataset when no medication is
          selected. With Any, people without the selected medication have unknown age at first dose. Lab
          charts use the highest matching measurement per patient.
        </p>
        <Link href="/workspace" className="btn w-fit">
          Open workspace <ArrowRight size={16} />
        </Link>
      </section>
      <section id="explain">
        <h2>Understand a result</h2>
        <p>
          Run a query and read <strong>How we counted</strong> under the total. Each step shows how many
          distinct patients match the conditions so far. With All, a step can remove patients. With Any,
          it can add patients who did not match an earlier condition.
        </p>
        <p>
          If the age step shows “No change” in the diabetes template, everyone who passed the first two
          steps was already an adult at their first prescription. We hide intermediate counts when
          comparing steps could reveal a small group.
        </p>
      </section>
      <section id="checks">
        <h2>Try invalid queries</h2>
        <p>
          In Workspace, choose <strong>Try invalid queries</strong> and run all four checks. The API
          rejects a patient lookup, a negative age and a lab timing rule with no medication. It evaluates
          the fourth query normally and withholds the result if a group is too small. Closing the demo
          leaves your filters and results in place.
        </p>
      </section>
      <section id="inspect">
        <h2>Check the latest import</h2>
        <p>
          Data quality reports the latest import. The importer keeps calendar dates as written, strips
          dosage information, normalizes supported lab units and records each rejection by file, record
          number and reason. Open-ended prescriptions are allowed.
        </p>
        <Link className="btn w-fit" href="/quality">
          View data quality <ArrowRight size={16} />
        </Link>
      </section>
      <section id="privacy">
        <h2>Privacy limits</h2>
        <p>
          Names, addresses and source IDs stay out of the research interface. The query API returns
          aggregates. Results are withheld when fewer than 10 patients match or when only 1–9 are
          excluded. One small group hides the entire chart.
        </p>
        <p>
          Comparing overlapping queries can still reveal small differences. Before using sensitive data,
          restrict access, audit equivalent queries across sessions and withhold results whose
          differences would expose small groups. The public demo uses synthetic data only.
        </p>
      </section>
      <section id="local">
        <h2>Run locally</h2>
        <p>
          To test the original Coherent dataset, download the ZIP from the hackathon brief and run Helix
          on your computer. The hosted demo uses separately generated records, so its counts differ. Use
          Node.js 22 and pnpm. Start the local database in one terminal, then import the four CSVs and
          start the web app in another.
        </p>
        <pre>corepack pnpm install{'\n'}corepack pnpm db:local</pre>
        <pre>corepack pnpm pipeline --input ./data{'\n'}corepack pnpm --filter web dev</pre>
        <LocalSetupLink />
      </section>
      <p>
        Source ·{' '}
        <a href="https://registry.opendata.aws/synthea-coherent-data/">MITRE Coherent Data Set</a> ·{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. The full import normalizes
        and pseudonymizes records. The small demo generates its own records.
      </p>
    </main>
  )
}
