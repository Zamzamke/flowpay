// The FlowPay mark (a rising line in a rounded square) and, optionally,
// the wordmark. Used in the landing page, the app header and the auth pages.
// The same mark is the favicon (public/favicon.svg).
export function LogoMark({ size = 28 }) {
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="32" height="32" rx="8" fill="#1f6f5c" />
      <path
        d="M7.5 21.5l5-5 4 3 7.5-8"
        fill="none"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="11.5" r="2.2" fill="#fff" />
    </svg>
  )
}

export function Logo({ size = 28 }) {
  return (
    <span className="logo">
      <LogoMark size={size} />
      <span className="logo-word">FlowPay</span>
    </span>
  )
}
