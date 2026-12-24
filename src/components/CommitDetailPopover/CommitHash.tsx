import { useEffect, useState } from 'react'
import type { CommitId } from '../../git-engine'

const COPIED_MS = 2000

const COPY_PATH =
  'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM16 5V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1'
const CHECK_PATH = 'M5 12.5l4.5 4.5L19 7.5'

const STATUS_TEXT = {
  idle: '',
  copied: 'Copied',
  failed: "Couldn't copy. Select the hash to copy it.",
}

interface CommitHashProps {
  hash: CommitId
}

function CommitHash({ hash }: CommitHashProps) {
  const [copyState, setCopyState] = useState<keyof typeof STATUS_TEXT>('idle')

  useEffect(() => {
    if (copyState !== 'copied') return
    const timer = setTimeout(() => setCopyState('idle'), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copyState])

  async function handleCopy() {
    try {
      // `clipboard` is missing outside secure contexts; that lands in the
      // catch as well.
      await navigator.clipboard.writeText(hash)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <>
      <div className="commit-detail-hash">
        <code className="commit-detail-code">{hash}</code>
        <button
          type="button"
          className="commit-detail-icon-button"
          aria-label="Copy commit hash"
          title="Copy commit hash"
          onClick={handleCopy}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              d={copyState === 'copied' ? CHECK_PATH : COPY_PATH}
            />
          </svg>
        </button>
      </div>
      <p role="status" className="commit-detail-copy-status">
        {STATUS_TEXT[copyState]}
      </p>
    </>
  )
}

export default CommitHash
