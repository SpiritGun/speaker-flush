/**
 * The native palette: real colour values for what classNames can't reach (Skia drawings,
 * SF Symbol tints, the orb's type). The page tokens themselves live in src/global.css;
 * keep the two in step. This is the one file allowed to hold raw colours.
 */

/** Tektur, the app's one typeface (SIL OFL, assets/fonts). Loaded in the root layout. */
export const Type = {
  regular: 'Tektur-Regular',
  medium: 'Tektur-Medium',
} as const;

export type LookName = 'alpine' | 'navy';

/**
 * The two looks. Alpine: alpine-white rubber, the title pressed in deep navy. Navy: deep-navy
 * rubber, the title inlaid in alpine white. Either way the orb sits in the same navy puck,
 * seated in a thick white rubber collar, so the orb itself never changes.
 */
export const Looks = {
  alpine: {
    scheme: 'light',
    page: '#EEF0EC',
    title: {
      fill: '#0B1F36',
      lip: 'rgba(255, 255, 255, 1)',
      topWall: 'rgba(0, 8, 20, 0.75)',
      lowWall: 'rgba(255, 255, 255, 0.35)',
      wisp: [11 / 255, 31 / 255, 54 / 255, 0.42],
    },
    /** The collar: lit from the top left, casting a soft navy shadow down and right. */
    collar: {
      stops: ['#F8F9F6', '#E6E9E4', '#DFE3DD'],
      light: 'rgba(255, 255, 255, 0.95)',
      shadow: 'rgba(11, 31, 54, 0.2)',
      contact: 'rgba(11, 31, 54, 0.1)',
      glow: null,
      outline: null,
    },
    bar: {
      fill: 'rgba(255, 255, 255, 0.55)',
      edge: 'rgba(11, 31, 54, 0.12)',
      shadow: 'rgba(11, 31, 54, 0.14)',
      bubble: 'rgba(11, 31, 54, 0.07)',
      bubbleEdge: 'rgba(255, 255, 255, 0.8)',
    },
  },
  navy: {
    scheme: 'dark',
    page: '#07131F',
    title: {
      fill: '#EEF0EC',
      lip: 'rgba(0, 6, 14, 0.65)',
      topWall: 'rgba(11, 31, 54, 0.55)',
      lowWall: 'rgba(255, 255, 255, 0.7)',
      wisp: [0.87, 0.95, 0.99, 0.5],
    },
    /** The same white collar on a dark page: it glows softly instead of casting a shadow. */
    collar: {
      stops: ['#F8F9F6', '#E6E9E4', '#D7DCD5'],
      light: null,
      shadow: null,
      contact: null,
      glow: ['rgba(238, 244, 248, 0.28)', 'rgba(220, 236, 246, 0.14)', 'rgba(200, 228, 244, 0.06)'],
      outline: 'rgba(255, 255, 255, 0.35)',
    },
    bar: {
      fill: 'rgba(28, 46, 68, 0.55)',
      edge: 'rgba(255, 255, 255, 0.1)',
      shadow: 'rgba(0, 0, 0, 0.45)',
      bubble: 'rgba(255, 255, 255, 0.12)',
      bubbleEdge: 'rgba(255, 255, 255, 0.16)',
    },
  },
} as const;

/** The orb and its dial: the same in both looks. */
export const Orb = {
  accent: '#19C3E6',
  tick: '#8AA0B1',
  track: 'rgba(255, 255, 255, 0.06)',
  /** The halo behind the orb's white type, so it reads over water and dry glass alike. */
  halo: '#07131F',
  white: '#FFFFFF',
  puck: ['#12294A', '#0C1F38', '#081629'],
  puckEdge: 'rgba(11, 31, 54, 0.55)',
  puckRim: 'rgba(255, 255, 255, 0.1)',
  puckDeep: 'rgba(0, 0, 0, 0.45)',
  puckWell: 'rgba(0, 0, 0, 0.35)',
  collarRim: 'rgba(255, 255, 255, 0.95)',
  collarFoot: 'rgba(11, 31, 54, 0.15)',
} as const;
