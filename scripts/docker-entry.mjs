import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const readKey = (name) => readFileSync('/keys/' + name, 'utf8').trim()
const execution = spawnSync(
  'node',
  ['--import', 'tsx', 'apps/cli/src/main.ts', ...process.argv.slice(2)],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: 'postgres://helix:' + readKey('db') + '@db:5432/helix',
      PATIENT_KEY: readKey('patient'),
    },
  },
)
process.exitCode = execution.status ?? 1
