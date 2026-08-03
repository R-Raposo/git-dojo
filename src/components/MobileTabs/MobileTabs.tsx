import { useState } from 'react'
import type { ReactNode } from 'react'
import './MobileTabs.css'

export interface MobileTab {
  id: string
  label: string
  content: ReactNode
}

interface MobileTabsProps {
  tabs: MobileTab[]
  defaultTabId: string
}

function MobileTabs({ tabs, defaultTabId }: MobileTabsProps) {
  const [activeTabId, setActiveTabId] = useState(defaultTabId)

  return (
    <div className="mobile-tabs">
      <div className="mobile-tabs-list" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`mobile-tab-${tab.id}`}
            aria-selected={tab.id === activeTabId}
            aria-controls={`mobile-tabpanel-${tab.id}`}
            className={
              tab.id === activeTabId
                ? 'mobile-tabs-tab mobile-tabs-tab-active'
                : 'mobile-tabs-tab'
            }
            onClick={() => setActiveTabId(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className="mobile-tabs-panel"
          role="tabpanel"
          id={`mobile-tabpanel-${tab.id}`}
          aria-labelledby={`mobile-tab-${tab.id}`}
          hidden={tab.id !== activeTabId}
        >
          {tab.content}
        </div>
      ))}
    </div>
  )
}

export default MobileTabs
