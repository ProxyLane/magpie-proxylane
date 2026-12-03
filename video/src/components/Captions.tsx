import {interpolate, useCurrentFrame} from 'remotion';
import {clamp, easeOut} from '../motion';
import {color, fontFamily} from '../theme';
import {LINES, sec} from '../timeline';

/** Words spoken in ink; the rest of each caption sits back in Steel. */
const EMPHASIS: Record<string, string[]> = {
  reveal: ['every', 'account', 'really', 'leaves', 'from.'],
  connect: ['once'],
  give: ['One', 'click', 'own', 'static', 'home', 'IP'],
  more: ['proxylane.dev,', '20%', 'off', 'first', 'order'],
  labels: ['labeled,', 'who', 'uses', 'what'],
};

/** Lines already shown big on screen don't need a caption. */
const HIDDEN = new Set(['five', 'shared', 'banned', 'end']);

/** Bottom-centre kinetic captions: each word rises in as it is spoken. */
export const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const current = LINES.find((line) => !HIDDEN.has(line.id) && frame >= sec(line.start) - 4 && frame < sec(line.start + line.duration) + 14);
  if (!current) {
    return null;
  }
  const lineEnd = sec(current.start + current.duration) + 14;
  const emphasis = new Set(EMPHASIS[current.id] ?? []);
  // Captions carry no periods, so show one sentence at a time instead of running them together.
  const sentences: {words: typeof current.words; from: number}[] = [];
  current.words.forEach((word, index) => {
    if (index === 0 || /[.?!]$/.test(current.words[index - 1].w)) {
      sentences.push({words: [], from: sec(current.start + word.t) - 4});
    }
    sentences[sentences.length - 1].words.push(word);
  });
  const sentenceIndex = Math.max(0, sentences.findLastIndex((sentence) => frame >= sentence.from));
  const sentence = sentences[sentenceIndex];
  const until = sentenceIndex + 1 < sentences.length ? sentences[sentenceIndex + 1].from : lineEnd;
  const out = interpolate(frame, [until - 6, until], [1, 0], clamp);
  return (
    <div
      style={{
        position: 'absolute',
        left: 160,
        right: 160,
        bottom: 64,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        columnGap: 12,
        rowGap: 4,
        fontFamily,
        fontSize: 40,
        fontWeight: 500,
        letterSpacing: '-0.025em',
        lineHeight: 1.2,
        opacity: out,
      }}
    >
      {sentence.words.map((word, index) => {
        const start = sec(current.start + word.t) - 3;
        const progress = interpolate(frame, [start, start + 7], [0, 1], {...clamp, easing: easeOut});
        const clean = word.w.replace(/\.$/, '');
        const strong = emphasis.has(clean) || emphasis.has(word.w);
        return (
          <span
            key={index}
            style={{
              color: strong ? color.ink : color.steel,
              fontWeight: strong ? 600 : 500,
              opacity: progress,
              transform: `translateY(${(1 - progress) * 14}px)`,
              filter: progress < 0.98 ? `blur(${(1 - progress) * 6}px)` : undefined,
              display: 'inline-block',
            }}
          >
            {clean}
          </span>
        );
      })}
    </div>
  );
};
