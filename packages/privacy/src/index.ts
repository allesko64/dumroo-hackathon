export const minimum = 10

// The population is public, so the difference must also be safe to disclose.
function canPublish(count: number, population: number) {
  return (
    Number.isSafeInteger(count) &&
    count >= minimum &&
    (count === population || population - count >= minimum)
  )
}

// Comparing two cumulative counts can expose a small group.
export function releaseSteps(population: number, counts: number[], join: 'and' | 'or') {
  const unsafe = counts.some((count, i) => {
    const previous = i === 0 ? (join === 'and' ? population : 0) : counts[i - 1]
    const change = join === 'and' ? previous - count : count - previous
    return !canPublish(count, population) || (change !== 0 && change < minimum)
  })
  // Mask the whole intermediate sequence so its gaps do not identify the sensitive step.
  if (!unsafe) return counts
  return counts.map((count, i) =>
    i === counts.length - 1 && canPublish(count, population) ? count : null,
  )
}

// Suppress the whole distribution if a small cell could be recovered by subtraction.
export function releaseSeries(counts: Record<string, number>) {
  const rows = Object.entries(counts).map(([label, count]) => ({ label, count }))
  return rows.length && rows.every((row) => row.count >= minimum) ? rows : null
}

export function release(
  count: number,
  total: number,
  elapsed: number,
  groups: Record<'age' | 'gender' | 'lab', Record<string, number>>,
) {
  if (!canPublish(count, total)) return { suppressed: true as const }
  return {
    suppressed: false as const,
    count,
    ms: Math.round(elapsed),
    percent: Math.round((count / total) * 1000) / 10,
    age: releaseSeries(groups.age),
    gender: releaseSeries(groups.gender),
    lab: releaseSeries(groups.lab),
  }
}
