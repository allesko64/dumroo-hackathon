import { querySchema } from '@helix/shared'
import { research } from '@helix/query-engine'

// Per-process limits protect the local demo. Use a shared limiter across production replicas.
const visits = new Map<string, { start: number; n: number }>()
function overLimit(request: Request) {
  const key = process.env.VERCEL ? request.headers.get('x-real-ip') || 'public' : 'local'
  const now = Date.now()
  for (const [k, v] of visits) if (v.start + 60_000 <= now) visits.delete(k)
  if (!visits.has(key) && visits.size >= 5000) return true
  const entry = visits.get(key) ?? { start: now, n: 0 }
  visits.set(key, entry)
  return ++entry.n > 45
}
export async function POST(request: Request) {
  if (overLimit(request))
    return Response.json({ error: 'Query limit reached. Try again in a minute.' }, { status: 429 })
  let body: unknown
  try {
    const reader = request.body?.getReader()
    const decoder = new TextDecoder()
    let text = ''
    let size = 0
    while (reader) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > 2048) {
        await reader.cancel()
        return Response.json({ error: 'Query too large.' }, { status: 413 })
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    body = JSON.parse(text + decoder.decode())
  } catch {
    body = null
  }
  const parsed = querySchema.safeParse(body)
  if (!parsed.success) {
    // Only return fixed messages. Never echo arbitrary fields or identifiers.
    const issue = parsed.error.issues[0]
    let error = 'Check the selected filters and values.'
    if (issue.code === 'unrecognized_keys' && issue.keys.includes('patient'))
      error = 'Patient identifiers cannot be used as filters. Choose a clinical condition instead.'
    else if (issue.path[0] === 'age') error = 'Minimum age must be a whole number between 0 and 120.'
    else if (issue.code === 'custom')
      error = 'Select a medication to define the first prescription date, or choose Any date.'
    return Response.json({ error }, { status: 400 })
  }
  try {
    return Response.json(await research(parsed.data), { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json(
      { error: 'Research data unavailable. Check the database and run the pipeline.' },
      { status: 503 },
    )
  }
}
