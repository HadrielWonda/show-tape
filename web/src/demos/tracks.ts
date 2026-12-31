/** One live demo, as the audience sees it. The demo itself is in `demo/src/demos/<id>.ts`. */
export interface Track {
  readonly id: string;
  readonly title: string;
  /** Why a business cares, in a sentence. */
  readonly why: string;
  /** The Ductape capability at work. */
  readonly feature: string;
  /** What the audience can pick from. */
  readonly choices?: readonly string[];
  /** A message the audience can rewrite. */
  readonly message?: string;
}

/** One side of the tape: tracks that belong together. */
export interface Side {
  readonly letter: 'A' | 'B';
  readonly title: string;
  readonly tracks: readonly Track[];
}

/** Every demo on the front page, in playing order. */
export const SIDES: readonly Side[] = [
  {
    letter: 'A',
    title: 'Running the shop',
    tracks: [
      {
        id: 'stock',
        title: 'Ten people want the last five tapes',
        why: 'Selling the same item twice means a refund and an apology.',
        feature: 'Databases',
      },
      {
        id: 'packing',
        title: 'The packing desk hears about every order',
        why: 'Checkout and packing stay in step without being wired together.',
        feature: 'Events',
      },
      {
        id: 'also-bought',
        title: 'Suggest the next tape',
        why: 'What other buyers took is the best guess at what this one wants.',
        feature: 'Graphs',
        choices: ['Signal 60', 'Tide 90', 'Ferric 46', 'Night Metal 90'],
      },
      {
        id: 'closest',
        title: 'Find a tape by mood',
        why: 'People describe what they want, not what it is called.',
        feature: 'Vector search',
        choices: ['Road trip', 'Late-night jazz', 'One album for a friend'],
      },
      {
        id: 'assistant',
        title: 'Read what a customer wrote',
        why: 'A free-form message becomes a ticket the support team can act on.',
        feature: 'AI models',
        message:
          'Hi, order T-1042 came with a snapped reel and the party is tomorrow. Can I get my money back?',
      },
      {
        id: 'sign-in',
        title: 'Spot a forged sign-in',
        why: 'A pass that has been changed, or taken elsewhere, must not open the door.',
        feature: 'Sessions',
      },
      {
        id: 'receipt',
        title: 'File a receipt',
        why: 'What goes into storage has to come out unchanged.',
        feature: 'Storage',
      },
    ],
  },
  {
    letter: 'B',
    title: 'When things go wrong',
    tracks: [
      {
        id: 'refund',
        title: 'An order fails halfway',
        why: 'The customer has paid, and then the last step breaks.',
        feature: 'Features with rollback',
      },
      {
        id: 'outage',
        title: 'The email provider goes down',
        why: 'Somebody else’s outage should not lose your customer’s receipt.',
        feature: 'Jobs with retries',
      },
      {
        id: 'split',
        title: 'Share the work between two providers',
        why: 'Depending on one supplier is a risk. Moving gradually is safer.',
        feature: 'Weighted quotas',
      },
      {
        id: 'rush',
        title: 'One customer hits checkout ten times',
        why: 'A bot or an impatient thumb should not swamp the shop.',
        feature: 'Rate limits',
      },
    ],
  },
];

/** Whether a demo with this id exists. */
export function isTrack(id: string): boolean {
  return SIDES.some(({ tracks }) => tracks.some((track) => track.id === id));
}
