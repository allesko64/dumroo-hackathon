import { database } from '@helix/database'
import { activeFilters, labs, querySchema, type Filter, type Query, type Result } from '@helix/shared'
import { release, releaseSteps } from '@helix/privacy'
import { sql, type SQL } from 'drizzle-orm'
import { explain } from './explain'

const comparison = { '>': sql`>`, '>=': sql`>=`, '<': sql`<`, '<=': sql`<=`, '=': sql`=` }

export function compile(input: Query) {
  const query = querySchema.parse(input)
  const { diagnosis, drug, age, lab, join } = query
  const tests: Record<Filter, SQL> = {
    diagnosis: sql`exists(select 1 from helix.conditions c where c.patient=p.id and c.code=${diagnosis})`,
    drug: sql`p.first_day is not null`,
    age: sql`p.years>=${age}`,
    lab: sql`l.peak is not null`,
  }
  const keys = activeFilters(query)
  const flags = keys.map((key) => sql`, ${tests[key]} as ${sql.identifier(key)}`)
  const match = (length: number) =>
    length
      ? sql.join(
          keys.slice(0, length).map((key) => sql.identifier(key)),
          join === 'or' ? sql` or ` : sql` and `,
        )
      : sql`true`
  // Compute population and intermediate totals from the exact same per-patient
  // flags as the charts. The final total already comes from the empty grouping set.
  const intermediate = keys
    .slice(0, -1)
    .map((_, i) => sql`, count(*) filter (where ${match(i + 1)})::int`)
  const timing =
    lab?.timing === 'after'
      ? sql`and o.day > md.first_day`
      : lab?.timing === 'before'
        ? sql`and o.day < md.first_day`
        : sql``
  // Separate plans preserve the fast exact lookup and the ingredient index for combination drugs.
  const prescriptions = drug
    ? sql`select patient,day from helix.medications where drug=${drug}
      union all
      select patient,day from helix.medications
      where drug like '% / %' and string_to_array(drug,' / ') @> array[${drug}]::text[]`
    : sql`select patient,day from helix.medications where false`
  const bands = lab ? labs[lab.code].bands : [0, 0]
  // One row per patient before grouping. Only aggregate cell counts leave PostgreSQL.
  return sql`with med as (
      select patient,min(day) first_day from (${prescriptions}) as matches group by patient
    ), tests as (
      select o.patient,max(o.result) peak from helix.observations o
      left join med md on o.patient=md.patient
      where o.code=${lab?.code ?? null} and o.unit=${lab ? labs[lab.code].unit : null} and o.result ${comparison[lab?.op ?? '>']} ${lab?.value ?? 0} ${timing}
      group by o.patient
    ), people as (
      select a.id,a.gender,d.first_day,extract(year from age(${drug ? sql`d.first_day` : sql`(select (summary->>'lastDate')::date from helix.pipeline_runs order by id desc limit 1)`},a.birth)) years
      from helix.patients a left join med d on a.id=d.patient
    ), candidates as materialized (
      select case when p.years is null then 'Unknown' when p.years<18 then 'Under 18'
        when p.years<45 then '18–44' when p.years<65 then '45–64' else '65+' end as age_band,
        case p.gender when 'M' then 'Male' when 'F' then 'Female' else 'Unknown' end as gender,
        case when l.peak is null then 'No match' when l.peak < ${bands[0]} then ${'< ' + bands[0]}
          when l.peak < ${bands[1]} then ${bands[0] + ' to < ' + bands[1]} else ${'≥ ' + bands[1]} end as lab_band
        ${sql.join(flags)}
      from people p left join tests l on l.patient=p.id
    )
    select age_band,gender,lab_band,count(*)::int n,
      (select array[count(*)::int ${sql.join(intermediate)}] from candidates) totals
    from candidates where ${match(keys.length)}
    group by grouping sets ((),(age_band),(gender),(lab_band))`
}

export async function research(input: Query): Promise<Result> {
  const start = performance.now()
  const { rows } = await database().execute<{
    n: number
    totals: number[]
    age_band: string
    gender: string
    lab_band: string
  }>(compile(input))
  const groups: Record<'age' | 'gender' | 'lab', Record<string, number>> = {
    age: {},
    gender: {},
    lab: {},
  }
  let count = 0
  for (const row of rows) {
    if (row.age_band) groups.age[row.age_band] = row.n
    else if (row.gender) groups.gender[row.gender] = row.n
    else if (row.lab_band) {
      if (input.lab) groups.lab[row.lab_band] = row.n
    } else count = row.n
  }
  const [population, ...intermediate] = rows[0].totals
  const result = release(count, population, performance.now() - start, groups)
  if (result.suppressed) return result
  const counts = releaseSteps(population, [...intermediate, count], input.join)
  return { ...result, explanation: explain(input, population, counts) }
}
