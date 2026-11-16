// Small line icons drawn for the onsen. All use currentColor.

import type { ReactNode } from 'react';
import type { Mood } from '../../shared/cast';
import type { WishType } from '../../shared/wishes';

type IconProps = { size?: number; className?: string; title?: string };

function Icon({ size = 20, className, title, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {children}
    </svg>
  );
}

const Pool = () => <rect x="3" y="9" width="18" height="11" rx="4" />;
const Wave = ({ y = 15 }: { y?: number }) => <path d={`M6 ${y} q1.5 -1.4 3 0 t3 0 t3 0 t3 0`} />;

export function OnsenMark(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 13.5 q-2 4 1.5 6.5 q4 2.6 11 0 q3.5 -2.5 1.5 -6.5" />
      <path d="M8.5 10.5 q-1.6 -2 0 -4 q1.6 -2 0 -4" />
      <path d="M12 10.5 q-1.6 -2 0 -4 q1.6 -2 0 -4" />
      <path d="M15.5 10.5 q-1.6 -2 0 -4 q1.6 -2 0 -4" />
    </Icon>
  );
}

export function WishIcon({ type, ...props }: IconProps & { type: WishType }) {
  switch (type) {
    case 'next':
      return (
        <Icon {...props}>
          <circle cx="8.5" cy="12" r="3.6" />
          <circle cx="15.5" cy="12" r="3.6" />
        </Icon>
      );
    case 'notNext':
      return (
        <Icon {...props}>
          <circle cx="6.5" cy="12" r="3.2" />
          <circle cx="17.5" cy="12" r="3.2" />
          <path d="M10.5 16 l3 -8" />
        </Icon>
      );
    case 'across':
      return (
        <Icon {...props}>
          <circle cx="12" cy="5.5" r="2.8" />
          <circle cx="12" cy="18.5" r="2.8" />
          <path d="M4 12 q2 -1.6 4 0 t4 0 t4 0 t4 0" />
        </Icon>
      );
    case 'samePool':
      return (
        <Icon {...props}>
          <Pool />
          <circle cx="9" cy="14.5" r="2.2" />
          <circle cx="15" cy="14.5" r="2.2" />
        </Icon>
      );
    case 'diffPool':
      return (
        <Icon {...props}>
          <rect x="2.5" y="9" width="8.5" height="10" rx="3" />
          <rect x="13" y="9" width="8.5" height="10" rx="3" />
          <circle cx="6.75" cy="14" r="1.8" />
          <circle cx="17.25" cy="14" r="1.8" />
        </Icon>
      );
    case 'inPool':
      return (
        <Icon {...props}>
          <Pool />
          <circle cx="12" cy="13.5" r="2.3" />
          <path d="M12 3 v3.5 M9.5 5 l2.5 2 l2.5 -2" />
        </Icon>
      );
    case 'notInPool':
    case 'groupNotInPool':
      return (
        <Icon {...props}>
          <Pool />
          <Wave />
          <path d="M5 5 l14 14" />
        </Icon>
      );
    case 'seat':
      return (
        <Icon {...props}>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <circle cx="8.5" cy="8.5" r="2.2" fill="currentColor" />
        </Icon>
      );
    case 'alone':
    case 'groupAlone':
      return (
        <Icon {...props}>
          <Pool />
          <circle cx="12" cy="14.5" r="2.4" />
          <path d="M5 5.5 h2 M17 5.5 h2" />
        </Icon>
      );
    case 'neighbor':
      return (
        <Icon {...props}>
          <circle cx="7.5" cy="12" r="3.2" />
          <circle cx="16.5" cy="12" r="3.2" strokeDasharray="2 2" />
        </Icon>
      );
    case 'groupShare':
      return (
        <Icon {...props}>
          <Pool />
          <circle cx="8" cy="14.5" r="1.9" />
          <circle cx="12" cy="14.5" r="1.9" />
          <circle cx="16" cy="14.5" r="1.9" />
        </Icon>
      );
    case 'groupNotNext':
      return (
        <Icon {...props}>
          <circle cx="6" cy="9" r="2.4" />
          <circle cx="6" cy="16" r="2.4" />
          <circle cx="18" cy="12.5" r="2.4" />
          <path d="M10.5 9.5 l3 6" />
        </Icon>
      );
    case 'count':
      return (
        <Icon {...props}>
          <Pool />
          <path d="M10 12.5 l2 -1.5 v6" />
          <path d="M9.5 3.5 h5" />
        </Icon>
      );
  }
}

export function MoodIcon({ mood, ...props }: IconProps & { mood: Mood }) {
  switch (mood) {
    case 'sleepy':
      return (
        <Icon {...props}>
          <path d="M15 4 a8 8 0 1 0 5 13 a6.5 6.5 0 0 1 -5 -13 z" />
          <path d="M16 9 h3 l-3 3 h3" strokeWidth="1.5" />
        </Icon>
      );
    case 'splashy':
      return (
        <Icon {...props}>
          <path d="M12 3 q-6 8 -6 11.5 a6 6 0 0 0 12 0 q0 -3.5 -6 -11.5 z" />
          <path d="M9.5 15 q0.5 2.5 3 3" />
        </Icon>
      );
    case 'chatty':
      return (
        <Icon {...props}>
          <path d="M4 6.5 q0 -2.5 2.5 -2.5 h11 q2.5 0 2.5 2.5 v7 q0 2.5 -2.5 2.5 h-7 l-4 3.5 v-3.5 h0 q-2.5 0 -2.5 -2.5 z" />
          <circle cx="9" cy="10" r="0.6" fill="currentColor" />
          <circle cx="12" cy="10" r="0.6" fill="currentColor" />
          <circle cx="15" cy="10" r="0.6" fill="currentColor" />
        </Icon>
      );
  }
}

/** Little signs for the pool labels. */
export function PoolIcon({ pool, size = 15 }: { pool: 'hot' | 'warm' | 'yuzu' | 'little'; size?: number }) {
  if (pool === 'yuzu') {
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
        <circle cx="8" cy="9.5" r="5.2" fill="#f3b73a" stroke="#b9811d" strokeWidth="1.2" />
        <path d="M8 4.3 q2.6 -3 5 -1.2 q-2.4 1.8 -5 1.2 z" fill="#5f9d5b" />
      </svg>
    );
  }
  if (pool === 'little') {
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M2.5 6 h11 l-1.4 7.5 h-8.2 z" fill="#c88f55" />
        <path d="M2.5 6 h11" />
        <path d="M5 6 q3 -4 6 0" />
      </svg>
    );
  }
  if (pool === 'warm') {
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M2 7 q1.5 -1.6 3 0 t3 0 t3 0 t3 0" />
        <path d="M2 11 q1.5 -1.6 3 0 t3 0 t3 0 t3 0" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M3 10 q-1 3 1.5 4 q3.5 1.4 7 0 q2.5 -1 1.5 -4" />
      <path d="M5.5 8 q-1.2 -1.4 0 -2.8 q1.2 -1.4 0 -2.8" />
      <path d="M8 8 q-1.2 -1.4 0 -2.8 q1.2 -1.4 0 -2.8" />
      <path d="M10.5 8 q-1.2 -1.4 0 -2.8 q1.2 -1.4 0 -2.8" />
    </svg>
  );
}

export const CheckIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5 12.5 l4.5 4.5 l9.5 -10" />
  </Icon>
);

export const AlertIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7 v6" />
    <circle cx="12" cy="16.6" r="0.6" fill="currentColor" />
  </Icon>
);

export const UndoIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9 7 l-4 4 l4 4" />
    <path d="M5 11 h9 a5 5 0 0 1 0 10 h-3" />
  </Icon>
);

export const ClearIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 4 v10" />
    <path d="M8 10 l4 4 l4 -4" />
    <path d="M4 19 h16" />
  </Icon>
);

export const LanternIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 2.5 v2" />
    <path d="M9 4.5 h6" />
    <path d="M7.5 7 q-2 5 0 10 h9 q2 -5 0 -10 z" />
    <path d="M9 19.5 h6" />
    <path d="M12 7 v10" strokeOpacity="0.5" />
  </Icon>
);

export const SoundIcon = ({ on, ...props }: IconProps & { on: boolean }) => (
  <Icon {...props}>
    <path d="M4 9.5 h3.5 l4.5 -4 v13 l-4.5 -4 h-3.5 z" />
    {on ? (
      <>
        <path d="M15.5 9 q1.8 3 0 6" />
        <path d="M18 6.5 q3.6 5.5 0 11" />
      </>
    ) : (
      <path d="M16 9.5 l5 5 M21 9.5 l-5 5" />
    )}
  </Icon>
);

export const SpringsIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3" y="12" width="8" height="8" rx="3" />
    <rect x="13" y="12" width="8" height="8" rx="3" />
    <path d="M7 9 q-1 -2 0 -4 M17 9 q-1 -2 0 -4 M12 8 q-1 -2 0 -4" />
  </Icon>
);

export const BuildIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3" y="10" width="18" height="10" rx="4" />
    <path d="M12 3 v7 M8.5 6.5 h7" />
  </Icon>
);

export const BackIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M14.5 5 l-7 7 l7 7" />
  </Icon>
);

export const CloseIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6 6 l12 12 M18 6 l-12 12" />
  </Icon>
);

export const ClockIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7 v5 l3.5 2" />
  </Icon>
);

export const PawIcon = (props: IconProps) => (
  <Icon {...props}>
    <ellipse cx="12" cy="15.5" rx="4.5" ry="3.8" />
    <circle cx="6.5" cy="9.5" r="1.8" />
    <circle cx="10" cy="6.5" r="1.8" />
    <circle cx="14" cy="6.5" r="1.8" />
    <circle cx="17.5" cy="9.5" r="1.8" />
  </Icon>
);

export const FlameIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 3 q5 5 5 10 a5 5 0 0 1 -10 0 q0 -3 2.5 -5 q0 3 2.5 4 q1 -4 0 -9 z" />
  </Icon>
);

export const RankIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 18 l2 -10 l4 4 l2 -6 l2 6 l4 -4 l2 10 z" />
  </Icon>
);

export const PuffIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M7 18 a4 4 0 0 1 -0.5 -8 a5 5 0 0 1 9.5 -2 a4 4 0 0 1 2.5 7.5 q-1 2.5 -4 2.5 z" />
    <path d="M9 21 q1 -1 2 0 M13 21 q1 -1 2 0" />
  </Icon>
);

export const ShuffleIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 7 h4 q3 0 5 5 t5 5 h4" />
    <path d="M3 17 h4 q2 0 3.5 -2.5 M14 9 q1.5 -2 3 -2 h4" />
    <path d="M18.5 4.5 l2.5 2.5 l-2.5 2.5 M18.5 14.5 l2.5 2.5 l-2.5 2.5" />
  </Icon>
);

export const PlusIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 5 v14 M5 12 h14" />
  </Icon>
);

export const HelpIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5 a2.5 2.5 0 1 1 3.5 2.3 q-1 0.5 -1 1.7 v0.5" />
    <circle cx="12" cy="17" r="0.6" fill="currentColor" />
  </Icon>
);

/** Steam wisps for difficulty (1 to 6, Gentle to Fiendish). */
export function SteamLevel({ level, size = 14 }: { level: number; size?: number }) {
  return (
    <span className="steam-level" aria-label={`Difficulty ${level} of 6`} role="img">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <svg key={i} viewBox="0 0 12 16" width={size * 0.75} height={size} aria-hidden="true">
          <path
            d="M6 15 q-4 -3 0 -7 q4 -4 0 -7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            opacity={i <= level ? 1 : 0.22}
          />
        </svg>
      ))}
    </span>
  );
}
