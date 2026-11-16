// Stand-in for `@devvit/analytics/server/reddit`: records Journey events in
// the harness log instead of sending them to Reddit.

import { logEvent, nextId } from './world';

const receipt = { status: 'JOURNEY_RECEIPT_VALID', message: 'Recorded by the local harness.' };

type Progress = { journeyId: string; progress: number; action?: string; actionDetails?: string };
type Interaction = { journeyId: string; action: string; actionDetails: string };
type End = { journeyId: string; complete: boolean; game?: { win: boolean; score: number } };

export const telemetry = {
  async startJourney() {
    const journeyId = `journey-${nextId('j')}`;
    logEvent('Journey.Start', { journeyId });
    return { journeyId, receipt };
  },
  async journeyProgress(request: Progress) {
    logEvent('Journey.Progress', { ...request });
    return { receipt };
  },
  async journeyInteraction(request: Interaction) {
    logEvent('Journey.Interaction', { ...request });
    return { receipt };
  },
  async endJourney(request: End) {
    logEvent('Journey.End', { ...request });
    return { receipt };
  },
  async appReady() {
    logEvent('App.Ready', {});
    return { receipt };
  },
};
