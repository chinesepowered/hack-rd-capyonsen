// Community spring titles are built from word lists, never free text.

export const TITLE_ADJECTIVES: readonly string[] = [
  'Sleepy',
  'Steamy',
  'Sunny',
  'Misty',
  'Cozy',
  'Bubbly',
  'Mossy',
  'Snowy',
  'Starry',
  'Drowsy',
  'Gentle',
  'Golden',
  'Pebbly',
  'Breezy',
  'Quiet',
  'Merry',
  'Lazy',
  'Hidden',
  'Rosy',
  'Velvet',
];

export const TITLE_NOUNS: readonly string[] = [
  'Yuzu',
  'Lantern',
  'Pebble',
  'Maple',
  'Cedar',
  'Bamboo',
  'Moon',
  'Cloud',
  'Willow',
  'Plum',
  'Ripple',
  'Teacup',
  'Snowflake',
  'Firefly',
  'Mochi',
  'Cherry',
  'Ember',
  'Fern',
  'Bell',
  'Kettle',
];

export type SpringTitle = { adj: number; noun: number };

export function isTitle(value: unknown): value is SpringTitle {
  if (typeof value !== 'object' || value === null) return false;
  if (!('adj' in value) || !('noun' in value)) return false;
  const { adj, noun } = value;
  return (
    typeof adj === 'number' &&
    typeof noun === 'number' &&
    Number.isInteger(adj) &&
    Number.isInteger(noun) &&
    adj >= 0 &&
    noun >= 0 &&
    adj < TITLE_ADJECTIVES.length &&
    noun < TITLE_NOUNS.length
  );
}

export function titleText(title: SpringTitle): string {
  const adj = TITLE_ADJECTIVES[title.adj] ?? 'Quiet';
  const noun = TITLE_NOUNS[title.noun] ?? 'Pebble';
  return `The ${adj} ${noun} Spring`;
}
