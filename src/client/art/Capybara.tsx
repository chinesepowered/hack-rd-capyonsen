// A capybara drawn in code. Each accessory gives a different silhouette, and
// the towel is patterned, so no guest relies on color alone.

import type { Guest } from '../../shared/cast';

export type Expression = 'auto' | 'happy';

const FUR = '#a8724c';
const FUR_DARK = '#8a5a3a';
const MUZZLE = '#c99a72';
const INK = '#2b1d14';

function Eyes({ guest, expression }: { guest: Guest; expression: Expression }) {
  if (expression === 'happy') {
    return (
      <g stroke={INK} strokeWidth="1.9" fill="none" strokeLinecap="round">
        <path d="M22 23.5 q3 -3.4 6 0" />
        <path d="M36 23.5 q3 -3.4 6 0" />
      </g>
    );
  }
  if (guest.accessory === 'shades') {
    return (
      <g>
        <rect x="19.5" y="18.5" width="10.5" height="7" rx="3" fill="#24242f" />
        <rect x="34" y="18.5" width="10.5" height="7" rx="3" fill="#24242f" />
        <path d="M30 21 h4" stroke="#24242f" strokeWidth="1.6" />
        <path d="M21.5 20.5 l3 -1" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M36 20.5 l3 -1" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.1" strokeLinecap="round" />
      </g>
    );
  }
  if (guest.mood === 'sleepy') {
    return (
      <g stroke={INK} strokeWidth="1.9" fill="none" strokeLinecap="round">
        <path d="M22 22 q3 2.6 6 0" />
        <path d="M36 22 q3 2.6 6 0" />
      </g>
    );
  }
  const r = guest.mood === 'splashy' ? 2.6 : 2.3;
  return (
    <g>
      <circle cx="25" cy="22" r={r} fill={INK} />
      <circle cx="39" cy="22" r={r} fill={INK} />
      <circle cx="25.8" cy="21.1" r="0.8" fill="#fff" />
      <circle cx="39.8" cy="21.1" r="0.8" fill="#fff" />
    </g>
  );
}

function Mouth({ guest, expression }: { guest: Guest; expression: Expression }) {
  if (expression === 'happy' || guest.mood === 'chatty') {
    return <path d="M28.6 38.4 q3.4 4.6 6.8 0 z" fill="#8c3f3a" />;
  }
  return <path d="M29 38.6 q3 2 6 0" stroke="#6b4a35" strokeWidth="1.4" fill="none" strokeLinecap="round" />;
}

function Accessory({ guest }: { guest: Guest }) {
  switch (guest.accessory) {
    case 'yuzu':
      return (
        <g>
          <circle cx="32" cy="2.5" r="7" fill="#f3b73a" stroke="#cf8e1f" strokeWidth="1.2" />
          <circle cx="29.5" cy="0.5" r="0.7" fill="#d99a28" />
          <circle cx="34" cy="4" r="0.7" fill="#d99a28" />
          <circle cx="31" cy="5" r="0.6" fill="#d99a28" />
          <path d="M32 -4.4 q4.5 -3.6 8 -0.6 q-4 2.2 -8 0.6 z" fill="#5f9d5b" />
          <path d="M32 -4.4 v-1.8" stroke="#6b4a35" strokeWidth="1.1" strokeLinecap="round" />
        </g>
      );
    case 'duck':
      return (
        <g>
          <ellipse cx="31" cy="4" rx="9" ry="5.2" fill="#f7cd3f" stroke="#d9a51a" strokeWidth="1" />
          <path d="M22.5 3 q-3 -3 -1 -5 q2 2.5 4 2.6" fill="#f7cd3f" stroke="#d9a51a" strokeWidth="1" />
          <circle cx="36" cy="-2.5" r="4.6" fill="#f7cd3f" stroke="#d9a51a" strokeWidth="1" />
          <path d="M40 -2.6 l5 1.2 l-5 1.4 z" fill="#ef8a2e" />
          <circle cx="37.4" cy="-3.6" r="0.9" fill={INK} />
        </g>
      );
    case 'flower':
      return (
        <g transform="translate(48 9)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <ellipse
              key={deg}
              cx="0"
              cy="-3.4"
              rx="2.6"
              ry="3.6"
              fill="#f39cc3"
              stroke="#d7709f"
              strokeWidth="0.6"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle r="2.2" fill="#f8d24f" />
        </g>
      );
    case 'shades':
    case 'none':
      return null;
  }
}

function MoodMarks({ guest }: { guest: Guest }) {
  if (guest.mood === 'splashy') {
    return (
      <g fill="#7cc8e6" stroke="#3f8fb5" strokeWidth="0.6">
        <path d="M9 18 q-2 3.4 0 4.4 q2 -1 0 -4.4 z" />
        <path d="M55 24 q-2 3.4 0 4.4 q2 -1 0 -4.4 z" />
      </g>
    );
  }
  return null;
}

type Props = {
  guest: Guest;
  expression?: Expression;
  title?: string;
  className?: string;
};

export function Capybara({ guest, expression = 'auto', title, className }: Props) {
  const towel = `url(#towel-${guest.towel})`;
  return (
    <svg
      viewBox="0 -10 64 74"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {/* shoulders */}
      <path d="M5 64 C5 51 17 45 32 45 C47 45 59 51 59 64 Z" fill={FUR} />
      {/* towel draped around the neck */}
      <path
        d="M9 51.5 C17 46.5 47 46.5 55 51.5 L56.5 59 C46 55.4 18 55.4 7.5 59 Z"
        fill={towel}
        stroke="#00000033"
        strokeWidth="0.8"
      />
      <rect x="41" y="52" width="7" height="10" rx="2.2" fill={towel} stroke="#00000033" strokeWidth="0.8" />
      {/* ears */}
      <circle cx="18" cy="11.5" r="4.6" fill={FUR_DARK} />
      <circle cx="46" cy="11.5" r="4.6" fill={FUR_DARK} />
      <circle cx="18.4" cy="12" r="2.1" fill="#6e452c" />
      <circle cx="45.6" cy="12" r="2.1" fill="#6e452c" />
      {/* head: wide and blocky, as capybaras are */}
      <path d="M14 30 C14 16 21 8.5 32 8.5 C43 8.5 50 16 50 30 L50 35.5 C50 44 43 48.5 32 48.5 C21 48.5 14 44 14 35.5 Z" fill={FUR} />
      <path d="M17 18 C20 11.5 25.5 9.2 32 9.2 C38.5 9.2 44 11.5 47 18 C42 15 37 14 32 14 C27 14 22 15 17 18 Z" fill={FUR_DARK} opacity="0.55" />
      <ellipse cx="20.5" cy="31" rx="3.2" ry="2" fill="#e59a86" opacity="0.45" />
      <ellipse cx="43.5" cy="31" rx="3.2" ry="2" fill="#e59a86" opacity="0.45" />
      {/* muzzle and nose */}
      <path d="M20 34.5 C20 29 25 27 32 27 C39 27 44 29 44 34.5 C44 41.5 39 45.5 32 45.5 C25 45.5 20 41.5 20 34.5 Z" fill={MUZZLE} />
      <rect x="25.6" y="29.4" width="12.8" height="6.4" rx="3.2" fill="#4a3226" />
      <ellipse cx="29.4" cy="32.4" rx="1.3" ry="1" fill="#23160f" />
      <ellipse cx="34.6" cy="32.4" rx="1.3" ry="1" fill="#23160f" />
      <Mouth guest={guest} expression={expression} />
      <Eyes guest={guest} expression={expression} />
      <Accessory guest={guest} />
      {expression !== 'happy' && <MoodMarks guest={guest} />}
    </svg>
  );
}
