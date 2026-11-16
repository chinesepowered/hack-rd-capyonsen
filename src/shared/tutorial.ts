// The first-visit spring: three guests, two wishes, one hint at a time.

import type { Puzzle } from './solver';

export const TUTORIAL_PUZZLE: Puzzle = {
  layout: [
    { id: 'hot', size: 2 },
    { id: 'little', size: 2 },
  ],
  guests: ['pip', 'momo', 'kiwi'],
  wishes: [
    { t: 'inPool', a: 'pip', pool: 'hot' },
    { t: 'next', a: 'momo', b: 'kiwi' },
  ],
};

export type TutorialStep = {
  id: 'seat-pip' | 'seat-pair' | 'done';
  text: string;
};

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'seat-pip',
    text: 'Pip wishes for the hot pool. Drag Pip onto a hot pool seat, or tap Pip and then the seat.',
  },
  {
    id: 'seat-pair',
    text: 'That wish just came true. Now seat Momo and Kiwi side by side in the little pool.',
  },
  {
    id: 'done',
    text: 'Everyone is happy. That is the whole game!',
  },
];
