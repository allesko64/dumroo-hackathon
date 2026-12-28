import { sources, type Summary } from '@helix/shared'
export const number = (n: number) => n.toLocaleString('en-US')
export function Breakdown({ summary }: { summary: Summary }) {
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Source</th>
              <th>Rows read</th>
              <th>Accepted</th>
              <th>Removed</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => {
              const { total, accepted } = summary.files[s]
              return (
                <tr key={s}>
                  <td className="capitalize">{s}</td>
                  <td data-label="Read">{number(total)}</td>
                  <td data-label="Kept">{number(accepted)}</td>
                  <td data-label="Removed">{number(total - accepted)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="overline">Removal reasons</div>
      {Object.keys(summary.rejected).length === 0 && <p>No rows removed.</p>}
      {Object.entries(summary.rejected).map(([name, n]) => (
        <div className="rule" key={name}>
          {name}
          <strong>{number(n)}</strong>
        </div>
      ))}
    </>
  )
}
