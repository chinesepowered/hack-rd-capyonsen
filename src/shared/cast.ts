// The sixteen regulars of the onsen. Traits are fixed per character so players
// get to know them over time.

export type Towel = 'blue' | 'coral' | 'yellow' | 'green';
export type Accessory = 'yuzu' | 'duck' | 'shades' | 'flower' | 'none';
export type Mood = 'sleepy' | 'splashy' | 'chatty';

export type GuestId =
  | 'momo'
  | 'kiwi'
  | 'pip'
  | 'yuzu'
  | 'mochi'
  | 'tofu'
  | 'bean'
  | 'sesame'
  | 'plum'
  | 'nori'
  | 'biscuit'
  | 'clover'
  | 'poppy'
  | 'juniper'
  | 'pebble'
  | 'saffron';

export type Guest = {
  id: GuestId;
  name: string;
  towel: Towel;
  accessory: Accessory;
  mood: Mood;
  /** A short line shown in the guest tag. */
  quirk: string;
};

export const TOWELS: readonly Towel[] = ['blue', 'coral', 'yellow', 'green'];
export const ACCESSORIES: readonly Accessory[] = [
  'yuzu',
  'duck',
  'shades',
  'flower',
  'none',
];
export const MOODS: readonly Mood[] = ['sleepy', 'splashy', 'chatty'];

export const CAST: readonly Guest[] = [
  { id: 'momo', name: 'Momo', towel: 'coral', accessory: 'flower', mood: 'chatty', quirk: 'Knows everyone by name.' },
  { id: 'kiwi', name: 'Kiwi', towel: 'green', accessory: 'shades', mood: 'splashy', quirk: 'Cannonballs, every time.' },
  { id: 'pip', name: 'Pip', towel: 'yellow', accessory: 'duck', mood: 'splashy', quirk: 'Brought the duck. Again.' },
  { id: 'yuzu', name: 'Yuzu', towel: 'yellow', accessory: 'yuzu', mood: 'sleepy', quirk: 'Smells faintly of citrus.' },
  { id: 'mochi', name: 'Mochi', towel: 'blue', accessory: 'none', mood: 'sleepy', quirk: 'Asleep before the water is warm.' },
  { id: 'tofu', name: 'Tofu', towel: 'blue', accessory: 'duck', mood: 'chatty', quirk: "Narrates the duck's adventures." },
  { id: 'bean', name: 'Bean', towel: 'coral', accessory: 'shades', mood: 'splashy', quirk: 'Too cool to sit still.' },
  { id: 'sesame', name: 'Sesame', towel: 'green', accessory: 'yuzu', mood: 'chatty', quirk: 'Has a fact about every yuzu.' },
  { id: 'plum', name: 'Plum', towel: 'coral', accessory: 'yuzu', mood: 'sleepy', quirk: 'Snores in a gentle hum.' },
  { id: 'nori', name: 'Nori', towel: 'green', accessory: 'none', mood: 'sleepy', quirk: 'Floats like a little log.' },
  { id: 'biscuit', name: 'Biscuit', towel: 'yellow', accessory: 'shades', mood: 'chatty', quirk: 'Reviews every pool out loud.' },
  { id: 'clover', name: 'Clover', towel: 'green', accessory: 'flower', mood: 'splashy', quirk: 'Splashes, then apologizes.' },
  { id: 'poppy', name: 'Poppy', towel: 'coral', accessory: 'duck', mood: 'chatty', quirk: 'Introduces the duck to strangers.' },
  { id: 'juniper', name: 'Juniper', towel: 'blue', accessory: 'flower', mood: 'splashy', quirk: 'Makes waves on purpose.' },
  { id: 'pebble', name: 'Pebble', towel: 'blue', accessory: 'yuzu', mood: 'sleepy', quirk: 'Small, round, very calm.' },
  { id: 'saffron', name: 'Saffron', towel: 'yellow', accessory: 'flower', mood: 'chatty', quirk: 'Hums old songs between chats.' },
];

export const GUEST_IDS: readonly GuestId[] = CAST.map((g) => g.id);

const GUEST_ID_SET: ReadonlySet<string> = new Set(GUEST_IDS);

export function isGuestId(value: unknown): value is GuestId {
  return typeof value === 'string' && GUEST_ID_SET.has(value);
}

const BY_ID: ReadonlyMap<GuestId, Guest> = new Map(CAST.map((g) => [g.id, g]));

export function guestById(id: GuestId): Guest {
  const guest = BY_ID.get(id);
  if (!guest) {
    throw new Error(`Unknown guest ${id}`);
  }
  return guest;
}

export const TOWEL_LABEL: Record<Towel, { color: string; pattern: string; phrase: string }> = {
  blue: { color: 'blue', pattern: 'striped', phrase: 'striped blue towel' },
  coral: { color: 'coral', pattern: 'dotted', phrase: 'dotted coral towel' },
  yellow: { color: 'yellow', pattern: 'checked', phrase: 'checked yellow towel' },
  green: { color: 'green', pattern: 'wavy', phrase: 'wavy green towel' },
};

export const ACCESSORY_LABEL: Record<Accessory, string> = {
  yuzu: 'a yuzu on the head',
  duck: 'a rubber duck',
  shades: 'sunglasses',
  flower: 'a flower',
  none: 'no accessory',
};

export const MOOD_LABEL: Record<Mood, string> = {
  sleepy: 'sleepy',
  splashy: 'splashy',
  chatty: 'chatty',
};

export function describeGuest(guest: Guest): string {
  return `${guest.name}: ${TOWEL_LABEL[guest.towel].phrase}, ${ACCESSORY_LABEL[guest.accessory]}, ${MOOD_LABEL[guest.mood]}`;
}
