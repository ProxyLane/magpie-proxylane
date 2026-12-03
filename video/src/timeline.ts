import vo from './vo.json';

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export type Word = {w: string; t: number};
export type Line = {id: string; scene: string; start: number; duration: number; caption: string; words: Word[]};

export const LINES: Line[] = vo.lines;
/** The end card holds a little past the last word. */
export const TOTAL_SECONDS = vo.total + 3.0;
export const TOTAL_FRAMES = Math.ceil(TOTAL_SECONDS * FPS);

export const sec = (seconds: number): number => Math.round(seconds * FPS);

const byId = Object.fromEntries(LINES.map((line) => [line.id, line]));

export const line = (id: string): Line => {
  const found = byId[id];
  if (!found) {
    throw new Error(`Unknown voice line ${id}`);
  }
  return found;
};

/** Seconds where a voice line starts. */
export const startOf = (id: string): number => line(id).start;

/** Seconds where the n-th word of a line (0-based) is spoken. */
export const wordAt = (id: string, index: number): number => line(id).start + line(id).words[index].t;

/** Where each part of the film begins, in seconds. */
export const T = {
  hook: 0,
  reveal: startOf('reveal') - 0.25,
  connect: startOf('connect') - 0.1,
  give: startOf('give') - 0.2,
  lanes: startOf('give') + 1.9,
  more: startOf('more') - 0.25,
  labels: startOf('labels') - 0.2,
  end: startOf('end') - 0.3,
  total: TOTAL_SECONDS,
};
