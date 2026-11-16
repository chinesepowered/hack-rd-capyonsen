// Devvit Journeys instrumentation. Telemetry must never break the game, so
// every call is fire-and-forget with errors swallowed.

import { telemetry } from '@devvit/analytics/client/reddit';

let started = false;
let bestProgress = 0;

function quiet(promise: Promise<unknown>): void {
  promise.catch(() => undefined);
}

export const journey = {
  ready(): void {
    quiet(telemetry.appReady());
  },
  /** Call on the player's first committed move of a session. */
  start(): void {
    if (started) return;
    started = true;
    bestProgress = 0;
    quiet(telemetry.startJourney());
  },
  progress(fraction: number, action: string): void {
    const clamped = Math.max(0, Math.min(1, fraction));
    if (clamped <= bestProgress) return;
    bestProgress = clamped;
    journey.start();
    quiet(telemetry.progress({ progress: clamped, action }));
  },
  interaction(action: string, actionDetails?: string): void {
    journey.start();
    quiet(telemetry.interaction(actionDetails ? { action, actionDetails } : { action }));
  },
  end(complete: boolean, score?: number): void {
    if (!started) return;
    started = false;
    quiet(
      telemetry.endJourney(
        score === undefined ? { complete } : { complete, game: { win: complete, score } }
      )
    );
  },
};
