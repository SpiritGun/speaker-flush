import * as StoreReview from 'expo-store-review';

// Ask after a few successful flushes, never on the first one. The store itself
// decides whether the prompt appears (Apple shows it at most 3 times a year).
const ASK_AT_FLUSHES = [3, 10, 30];
// Let the "Speaker clear" moment land before the system sheet slides up.
const DELAY_MS = 2000;

export function maybeAskForRating(flushCount: number) {
  if (!ASK_AT_FLUSHES.includes(flushCount)) return;
  setTimeout(() => {
    StoreReview.hasAction()
      .then((available) => (available ? StoreReview.requestReview() : undefined))
      .catch(() => undefined);
  }, DELAY_MS);
}
