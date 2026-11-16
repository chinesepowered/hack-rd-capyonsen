import { describe, expect, it } from 'vitest';
import { buildBoard, type PoolSpec } from '../../src/shared/layout';
import { parseWish, wishGuests, wishStatus, wishText, type Placement, type Wish } from '../../src/shared/wishes';
import type { GuestId } from '../../src/shared/cast';

describe('wish sentences', () => {
  const cases: [Wish, string][] = [
    [{ t: 'next', a: 'momo', b: 'kiwi' }, 'Momo sits next to Kiwi.'],
    [{ t: 'notNext', a: 'pip', b: 'bean' }, "Pip won't sit next to Bean."],
    [{ t: 'groupNotInPool', g: { kind: 'mood', value: 'splashy' }, pool: 'hot' }, 'No splashers in the hot pool.'],
    [{ t: 'groupAlone', g: { kind: 'mood', value: 'sleepy' } }, 'Sleepy guests sit alone in their pool.'],
    [{ t: 'groupShare', g: { kind: 'acc', value: 'yuzu' } }, 'Everyone with a yuzu shares a pool.'],
    [{ t: 'seat', a: 'tofu', kind: 'corner' }, 'Tofu takes a corner seat.'],
    [
      { t: 'count', g: { kind: 'towel', value: 'blue' }, pool: 'warm', n: 2 },
      'The warm pool has exactly two striped blue towels.',
    ],
    [{ t: 'groupNotInPool', g: { kind: 'acc', value: 'shades' }, pool: 'little' }, 'No sunglasses in the little pool.'],
    [{ t: 'groupNotNext', g: { kind: 'mood', value: 'splashy' }, h: { kind: 'mood', value: 'splashy' } }, "Splashers won't sit next to each other."],
    [{ t: 'alone', a: 'pebble' }, 'No one shares a pool with Pebble.'],
    [{ t: 'groupNotInPool', g: { kind: 'acc', value: 'yuzu' }, pool: 'hot' }, 'No guests with a yuzu in the hot pool.'],
    [{ t: 'count', g: { kind: 'acc', value: 'yuzu' }, pool: 'yuzu', n: 1 }, 'The yuzu pool has exactly one guest with a yuzu.'],
    [{ t: 'neighbor', a: 'momo' }, 'Someone sits right next to Momo.'],
  ];
  it.each(cases)('%o reads "%s"', (wish, text) => {
    expect(wishText(wish)).toBe(text);
  });

  it('never uses an em dash', () => {
    for (const [wish] of cases) expect(wishText(wish)).not.toContain(String.fromCharCode(0x2014));
  });
});

describe('live wish status', () => {
  const layout: PoolSpec[] = [
    { id: 'hot', size: 3 },
    { id: 'little', size: 2 },
  ];
  const board = buildBoard(layout);
  const guests: GuestId[] = ['momo', 'kiwi', 'pip', 'mochi'];
  const status = (w: Wish, placement: Placement): string => wishStatus(w, { board, guests, placement });

  it('stays neutral until the guests involved are seated', () => {
    const w: Wish = { t: 'next', a: 'momo', b: 'kiwi' };
    expect(status(w, {})).toBe('neutral');
    expect(status(w, { momo: 0 })).toBe('neutral');
    expect(status(w, { momo: 0, kiwi: 1 })).toBe('ok');
    expect(status(w, { momo: 0, kiwi: 2 })).toBe('broken');
  });

  it('breaks a group wish as soon as a member is in the wrong place', () => {
    const w: Wish = { t: 'groupNotInPool', g: { kind: 'mood', value: 'splashy' }, pool: 'hot' };
    expect(status(w, {})).toBe('neutral');
    expect(status(w, { kiwi: 3 })).toBe('neutral'); // Pip (also splashy) still waiting
    expect(status(w, { kiwi: 3, pip: 4 })).toBe('ok');
    expect(status(w, { kiwi: 0 })).toBe('broken');
  });

  it('counts guests in a pool', () => {
    const w: Wish = { t: 'count', g: { kind: 'mood', value: 'splashy' }, pool: 'little', n: 1 };
    expect(status(w, { kiwi: 3 })).toBe('neutral');
    expect(status(w, { kiwi: 3, pip: 0 })).toBe('ok');
    expect(status(w, { kiwi: 3, pip: 4 })).toBe('broken');
  });

  it('checks company and solitude', () => {
    expect(status({ t: 'alone', a: 'mochi' }, { mochi: 3 })).toBe('ok');
    expect(status({ t: 'alone', a: 'mochi' }, { mochi: 3, momo: 4 })).toBe('broken');
    expect(status({ t: 'neighbor', a: 'momo' }, { momo: 0 })).toBe('neutral');
    expect(status({ t: 'neighbor', a: 'momo' }, { momo: 0, kiwi: 1 })).toBe('ok');
    expect(status({ t: 'neighbor', a: 'momo' }, { momo: 0, kiwi: 2, pip: 3, mochi: 4 })).toBe('broken');
  });

  it('highlights the members of a group', () => {
    expect(wishGuests({ t: 'groupShare', g: { kind: 'mood', value: 'splashy' } }, guests)).toEqual(['kiwi', 'pip']);
  });
});

describe('parsing untrusted wishes', () => {
  it('accepts well-formed wishes and rejects the rest', () => {
    expect(parseWish({ t: 'next', a: 'momo', b: 'kiwi' })).toEqual({ t: 'next', a: 'momo', b: 'kiwi' });
    expect(parseWish({ t: 'next', a: 'momo', b: 'momo' })).toBeUndefined();
    expect(parseWish({ t: 'next', a: 'momo', b: 'snoo' })).toBeUndefined();
    expect(parseWish({ t: 'count', g: { kind: 'mood', value: 'sleepy' }, pool: 'hot', n: 9 })).toBeUndefined();
    expect(parseWish({ t: 'freeText', text: 'hello' })).toBeUndefined();
    expect(parseWish('next')).toBeUndefined();
  });
});
