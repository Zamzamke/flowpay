// Small line icons for the landing page. Decorative only: the text next
// to each icon carries the meaning, so they are hidden from screen readers.
function Icon({ children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

// Money in and money out.
export function TrackingIcon() {
  return (
    <Icon>
      <path d="M7 17V5M3.5 8.5 7 5l3.5 3.5" />
      <path d="M17 7v12M13.5 15.5 17 19l3.5-3.5" />
    </Icon>
  )
}

// A tag.
export function CategoryIcon() {
  return (
    <Icon>
      <path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.2 7.2a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.2-7.2a1 1 0 0 1-.3-.7Z" />
      <circle cx="8.5" cy="8.5" r="1.5" />
    </Icon>
  )
}

// A gauge: spending against a limit.
export function BudgetIcon() {
  return (
    <Icon>
      <path d="M4 16a8 8 0 1 1 16 0" />
      <path d="M12 16l4-5" />
      <path d="M3.5 20h17" />
    </Icon>
  )
}

// A small bar chart.
export function DashboardIcon() {
  return (
    <Icon>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
      <path d="M8 16v-4M12 16V8M16 16v-6" />
    </Icon>
  )
}

// A flag: a target to reach.
export function GoalIcon() {
  return (
    <Icon>
      <path d="M5 21V4" />
      <path d="M5 4.5h11l-2 3.5 2 3.5H5" />
    </Icon>
  )
}

export function CheckIcon() {
  return (
    <Icon>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  )
}

export function MenuIcon({ open }) {
  return (
    <Icon>
      {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
    </Icon>
  )
}
