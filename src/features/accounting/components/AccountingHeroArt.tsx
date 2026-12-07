/** Decorative hero artwork for the Accounting hub (matches design mock). */
export function AccountingHeroArt({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 320 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <ellipse cx="248" cy="150" rx="88" ry="18" fill="rgba(255,255,255,0.12)" />
      <path
        d="M210 42c18-22 48-28 70-18 14 6 24 20 26 36 2 18-6 34-20 44-10 7-22 10-34 8-16-2-30-12-38-26-8-14-8-30-4-44Z"
        fill="rgba(255,255,255,0.14)"
      />
      <path
        d="M188 70c12-16 34-22 52-14 12 5 20 16 22 29 2 14-4 28-15 36-8 6-18 8-28 6-14-2-26-10-32-22-6-12-6-24-1-35Z"
        fill="rgba(255,255,255,0.1)"
      />
      {/* Coins */}
      <ellipse cx="248" cy="128" rx="28" ry="10" fill="#F6C453" />
      <ellipse cx="248" cy="122" rx="28" ry="10" fill="#FFD978" />
      <ellipse cx="248" cy="116" rx="28" ry="10" fill="#F6C453" />
      <ellipse cx="248" cy="110" rx="28" ry="10" fill="#FFE8A3" />
      <text x="248" y="114" textAnchor="middle" fontSize="10" fontWeight="700" fill="#B8860B">
        $
      </text>
      {/* Chart document */}
      <rect x="168" y="48" width="72" height="88" rx="10" fill="white" opacity="0.95" />
      <rect x="180" y="60" width="48" height="8" rx="4" fill="#D6E8FA" />
      <rect x="180" y="76" width="14" height="40" rx="3" fill="#8FCB9B" />
      <rect x="198" y="90" width="14" height="26" rx="3" fill="#0666CB" />
      <rect x="216" y="84" width="14" height="32" rx="3" fill="#5B8DEF" />
      {/* Calculator */}
      <rect x="236" y="36" width="58" height="72" rx="10" fill="white" opacity="0.96" />
      <rect x="246" y="46" width="38" height="14" rx="3" fill="#E8F1FB" />
      <circle cx="252" cy="74" r="4" fill="#0666CB" />
      <circle cx="265" cy="74" r="4" fill="#0666CB" />
      <circle cx="278" cy="74" r="4" fill="#0666CB" />
      <circle cx="252" cy="88" r="4" fill="#8FCB9B" />
      <circle cx="265" cy="88" r="4" fill="#8FCB9B" />
      <circle cx="278" cy="88" r="4" fill="#F6C453" />
    </svg>
  )
}
