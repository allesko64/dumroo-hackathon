import type { Metadata } from 'next'
import '@fontsource-variable/inter'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@xyflow/react/dist/style.css'
import './globals.css'
import { Header } from '../components/header'

export const metadata: Metadata = {
  title: { default: 'Helix — Clinical research', template: '%s · Helix' },
  description:
    'Build clinical cohorts with synthetic data, explore aggregate results and test the data pipeline.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        {children}
      </body>
    </html>
  )
}
