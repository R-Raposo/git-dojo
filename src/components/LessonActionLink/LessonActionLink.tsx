import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import './LessonActionLink.css'

interface LessonActionLinkProps {
  to: string
  icon: 'back' | 'forward'
  children: ReactNode
  onClick?: () => void
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19 12H5M11 18l-6-6 6-6"
      />
    </svg>
  )
}

function ForwardIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 6l6 6-6 6M12 6l6 6-6 6"
      />
    </svg>
  )
}

function LessonActionLink({ to, icon, children, onClick }: LessonActionLinkProps) {
  return (
    <Link to={to} className="btn btn-secondary lesson-action-link" onClick={onClick}>
      {icon === 'back' && <BackIcon />}
      <span>{children}</span>
      {icon === 'forward' && <ForwardIcon />}
    </Link>
  )
}

export default LessonActionLink
