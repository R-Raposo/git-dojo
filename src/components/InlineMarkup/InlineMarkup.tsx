import type { ReactNode } from 'react'
import './InlineMarkup.css'

interface InlineMarkupProps {
  text: string
}

function InlineMarkup({ text }: InlineMarkupProps) {
  const parts: ReactNode[] = []
  let remaining = text
  let key = 0

  while (remaining.length > 0) {
    const start = remaining.indexOf('`')
    if (start === -1) {
      parts.push(remaining)
      break
    }
    const end = remaining.indexOf('`', start + 1)
    if (end === -1) {
      parts.push(remaining)
      break
    }
    if (start > 0) {
      parts.push(remaining.slice(0, start))
    }
    parts.push(
      <code key={key++} className="inline-command">
        {remaining.slice(start + 1, end)}
      </code>,
    )
    remaining = remaining.slice(end + 1)
  }

  return <>{parts}</>
}

export default InlineMarkup
