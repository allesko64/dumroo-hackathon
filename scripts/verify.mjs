import assert from 'node:assert/strict'
import { database, closeDatabase } from '@helix/database'
import { standard, templates } from '@helix/shared'
import { research } from '@helix/query-engine'

// Cross-check the application with a separate definition. No query-builder SQL,
// grouping or age() from the implementation is reused.
export async function verify() {
  const db = database().$client
  const { summary, id } = (
    await db.query('select id,summary from helix.pipeline_runs order by id desc limit 1')
  ).rows[0]
  const counts = (
    await db.query(`
   select count(*)::int n from helix.patients p
   where exists (select from helix.conditions c where c.patient=p.id and c.code='44054006')
   and exists (
     select from helix.medications m
     where m.patient=p.id and m.drug like '%metformin%'
       and to_char(m.day,'YYYYMMDD')::int - to_char(p.birth,'YYYYMMDD')::int >= 180000
       and not exists (select from helix.medications earlier where earlier.patient=p.id
         and earlier.drug like '%metformin%' and earlier.day < m.day)
       and exists (select from helix.observations o where o.patient=p.id
         and o.code='4548-4' and o.unit='%' and o.result>5.7 and o.day>m.day)
   )`)
  ).rows[0]
  const answer = await research(standard)
  const remainder = summary.files.patients.accepted - counts.n
  if (counts.n < 10 || (remainder > 0 && remainder < 10)) assert.deepEqual(answer, { suppressed: true })
  else assert.equal(answer.count, counts.n)
  console.log('Independent SQL matches application:', answer.suppressed ? 'suppressed' : answer.count)

  const rejected = (
    await db.query(
      `select source,reason,count(*)::int n, count(distinct record)::int unique_rows,
    min(record) first_record,max(record) last_record from helix.rejection_logs
    where run_id=$1 group by source,reason`,
      [id],
    )
  ).rows
  assert.equal(
    (
      await db.query(
        'select source,record from helix.rejection_logs where run_id=$1 group by source,record having count(*)>1',
        [id],
      )
    ).rowCount,
    0,
  )
  const reasons = {}
  for (const r of rejected) {
    assert.equal(r.n, r.unique_rows)
    assert.ok(r.first_record >= 1 && r.last_record <= summary.files[r.source].total)
    reasons[r.reason] = (reasons[r.reason] ?? 0) + r.n
  }
  assert.deepEqual(reasons, summary.rejected)
  for (const name of ['patients', 'conditions', 'medications', 'observations']) {
    const file = summary.files[name]
    const removed = rejected.filter((r) => r.source === name).reduce((n, r) => n + r.n, 0)
    assert.equal(file.total, file.accepted + removed)
    const row = (await db.query('select count(*)::int n from helix.' + name)).rows[0]
    assert.equal(row.n, file.accepted)
  }
  assert.equal(
    (await db.query("select count(*)::int n from helix.patients where id !~ '^[0-9a-f]{64}$'")).rows[0]
      .n,
    0,
  )
  assert.equal(
    (
      await db.query(
        "select code from helix.observations group by code having count(distinct coalesce(unit,''))>1",
      )
    ).rowCount,
    0,
  )
  console.log('Accepted totals, rejection logs, patient key format and lab units verified.')
  for (const [name, query] of Object.entries(templates)) {
    const warmup = await research(query)
    const measurements = []
    for (let i = 0; i < 5; i++) {
      const result = await research(query)
      assert.deepEqual({ ...result, ms: 0 }, { ...warmup, ms: 0 })
      if (!result.suppressed) measurements.push(result.ms)
    }
    console.log(
      name,
      measurements.length
        ? 'median of five warm calls ' + measurements.sort((a, b) => a - b)[2] + ' ms'
        : 'suppressed',
    )
  }
}
try {
  await verify()
} finally {
  await closeDatabase()
}
