// Shared SVG patterns, rendered once per page. Towels always carry a pattern
// so color is never the only cue: stripes, dots, checks and waves.

export function SvgDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
    >
      <defs>
        <pattern id="towel-blue" patternUnits="userSpaceOnUse" width="6" height="6">
          <rect width="6" height="6" fill="#3f7fc4" />
          <rect y="0" width="6" height="2.4" fill="#a9cdf0" />
        </pattern>
        <pattern id="towel-coral" patternUnits="userSpaceOnUse" width="6" height="6">
          <rect width="6" height="6" fill="#dc6b52" />
          <circle cx="1.5" cy="1.5" r="1.25" fill="#fff3ea" />
          <circle cx="4.5" cy="4.5" r="1.25" fill="#fff3ea" />
        </pattern>
        <pattern id="towel-yellow" patternUnits="userSpaceOnUse" width="7" height="7">
          <rect width="7" height="7" fill="#f2c54d" />
          <rect width="3.5" height="7" fill="#fff1c2" opacity="0.75" />
          <rect width="7" height="3.5" fill="#fff1c2" opacity="0.75" />
          <rect width="3.5" height="3.5" fill="#d99b1e" opacity="0.55" />
        </pattern>
        <pattern id="towel-green" patternUnits="userSpaceOnUse" width="8" height="5">
          <rect width="8" height="5" fill="#4f9a62" />
          <path d="M0 3 Q2 0.6 4 3 T8 3" fill="none" stroke="#c9ecc7" strokeWidth="1.3" />
        </pattern>
        <pattern id="planks" patternUnits="userSpaceOnUse" width="120" height="36">
          <rect width="120" height="36" fill="#e9d0a7" />
          <rect y="17" width="120" height="1.5" fill="#d2b083" />
          <rect y="35" width="120" height="1.5" fill="#d2b083" />
          <path d="M14 7 q12 -3 26 0 M70 26 q14 -3 28 0" stroke="#dcbd8f" strokeWidth="1.2" fill="none" />
          <rect x="58" y="0" width="1.4" height="17" fill="#d2b083" />
          <rect x="22" y="18" width="1.4" height="17" fill="#d2b083" />
        </pattern>
        <pattern id="ripples" patternUnits="userSpaceOnUse" width="44" height="22">
          <path d="M4 8 q6 -4 12 0 M26 17 q6 -4 12 0" stroke="#ffffff" strokeOpacity="0.32" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </pattern>
      </defs>
    </svg>
  );
}
