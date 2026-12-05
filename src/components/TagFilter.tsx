import React from 'react'

type Props = {
  tags: string[]
  active?: string | null
  onSelect: (tag: string | null) => void
}

/** Topic filter. aria-pressed tells assistive technology which topic is active. */
export default function TagFilter({ tags, active, onSelect }: Props) {
  const button = (label: string, value: string | null) => (
    <button
      key={label}
      type="button"
      aria-pressed={active === value}
      onClick={() => onSelect(value)}
      className={`min-h-[44px] rounded-full px-4 text-base font-medium ${
        active === value ? 'bg-navy text-white' : 'border border-line bg-white text-ink hover:border-navy'
      }`}
    >
      {label}
    </button>
  )
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by topic">
      {button('All topics', null)}
      {tags.map((t) => button(t, t))}
    </div>
  )
}
