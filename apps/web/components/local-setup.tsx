import { ArrowUpRight } from 'lucide-react'

export function LocalSetupLink() {
  return (
    <a
      className="setup-link"
      href="https://github.com/allesko64/dumroo-hackathon#run-on-your-computer"
      target="_blank"
      rel="noopener noreferrer"
    >
      Local setup on GitHub <ArrowUpRight size={15} aria-hidden />
    </a>
  )
}
