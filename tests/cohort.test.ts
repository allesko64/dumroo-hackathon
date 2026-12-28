import { expect, it } from 'vitest'
import { database, closeDatabase } from '@helix/database'
import { compile } from '@helix/query-engine'
import { blank, standard, type Query } from '@helix/shared'

// The fixture shadows table references only within this test connection.
// The application schema is never written to by the test.
it.runIf(process.env.TEST_POSTGRES === '1')(
  'counts distinct patients and honors exact age, day and lab boundaries',
  async () => {
    const db = database()
    const client = await db.$client.connect()
    try {
      await client.query(`
      create temp table patients(id text,birth date,gender text);
      create temp table medications(patient text,day date,drug text);
      create temp table conditions(patient text,code text);
      create temp table observations(patient text,day date,code text,result float,unit text default '%');
      create temp table pipeline_runs(id int,summary jsonb);
      insert into pipeline_runs values (1,'{"lastDate":"2018-01-01"}');
      insert into patients
        select i::text, date '2000-01-01' + (i=2)::int, 'F' from generate_series(1,6) i;
      insert into medications select id,date '2018-01-01','metformin' from patients;
      insert into medications select id,date '2019-03-01','metformin' from patients;
      insert into conditions select id,'44054006' from patients where id!='5';
      insert into observations(patient,day,code,result) values
        ('1','2018-01-02','4548-4',5.8), ('1','2018-01-03','4548-4',6.1),
        ('2','2018-01-02','4548-4',6.1), ('3','2018-01-01','4548-4',6.1),
        ('4','2018-01-02','4548-4',5.7), ('5','2018-01-02','4548-4',6.1),
        ('6','2018-01-02','2339-0',6.1);
    `)
      async function count(queryInput: Query) {
        const statement = db.execute(compile(queryInput)).getQuery()
        const query = statement.sql.replaceAll('helix.', 'pg_temp.')
        const result = await client.query(query, statement.params)
        return result.rows.find((r) => !r.age_band && !r.gender && !r.lab_band)
      }
      expect(await count(standard)).toMatchObject({ totals: [6, 5, 5, 4], n: 1 })
      expect(await count({ ...standard, lab: { ...standard.lab!, op: '>=' } })).toMatchObject({
        totals: [6, 5, 5, 4],
        n: 2,
      })
      expect(await count({ ...standard, join: 'or' })).toMatchObject({ totals: [6, 5, 6, 6], n: 6 })
      expect(await count({ ...standard, lab: { ...standard.lab!, timing: 'before' } })).toMatchObject({
        totals: [6, 5, 5, 4],
        n: 0,
      })
      expect(await count({ ...blank, age: 18 })).toMatchObject({ totals: [6], n: 5 })
      expect(await count(blank)).toMatchObject({ totals: [6], n: 6 })
    } finally {
      client.release(true)
      await closeDatabase()
    }
  },
)
