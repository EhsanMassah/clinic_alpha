import React from 'react'

export default function SkipToContent() {
  return (
    <a
      href="#main"
      className="sr-only z-[60] rounded-lg bg-white p-3 font-semibold text-navy focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:shadow-soft"
    >
      Skip to main content
    </a>
  )
}
