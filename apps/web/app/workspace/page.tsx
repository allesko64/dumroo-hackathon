import { Workspace } from './workspace'
import { templates, standard, type Summary } from '@helix/shared'
import { latest } from '@helix/database'
export const metadata = { title: 'Research workspace' }
export default async function Page({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const index = Number((await searchParams).template ?? 0)
  const run = await latest().catch(() => null)
  const summary = run?.summary as Summary | undefined
  return (
    <Workspace
      key={index}
      initial={Object.values(templates)[index] ?? standard}
      sample={!!summary?.sample}
    />
  )
}
