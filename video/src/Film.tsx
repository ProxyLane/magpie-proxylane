import {Audio} from '@remotion/media';
import {AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {Captions} from './components/Captions';
import {clamp} from './motion';
import {End} from './scenes/End';
import {Hook} from './scenes/Hook';
import {Lanes} from './scenes/Lanes';
import {Product} from './scenes/Product';
import {color} from './theme';
import {LINES, sec, startOf, T, TOTAL_FRAMES, wordAt} from './timeline';

const SFX: {at: number; name: string; volume?: number}[] = [
  {at: startOf('five') + 0.1, name: 'tick1', volume: 0.35},
  {at: startOf('shared'), name: 'thud', volume: 0.5},
  {at: wordAt('banned', 3), name: 'thud', volume: 0.7},
  {at: T.reveal, name: 'whoosh', volume: 0.45},
  {at: T.lanes, name: 'swell', volume: 0.35},
  {at: T.lanes + 0.4, name: 'success', volume: 0.35},
  {at: T.more + 2.0, name: 'success', volume: 0.25},
  {at: T.end, name: 'logo', volume: 0.5},
];

/** Scenes keep absolute frame numbers, so each one only mounts inside its own window. */
const Scenes: React.FC = () => {
  const frame = useCurrentFrame();
  const seconds = frame / 30;
  return (
    <>
      {seconds < T.reveal + 0.3 ? <Hook /> : null}
      {seconds >= T.reveal && seconds < T.end + 0.4 ? <Product /> : null}
      {seconds >= T.lanes && seconds < T.more ? <Lanes /> : null}
      {seconds >= T.end ? <End /> : null}
    </>
  );
};

/** A quick white flash where the night hook opens into the product. */
const Flash: React.FC = () => {
  const frame = useCurrentFrame();
  const at = sec(T.reveal);
  const o = interpolate(frame, [at - 4, at, at + 10], [0, 0.9, 0], clamp);
  return <AbsoluteFill style={{background: '#fff', opacity: o, pointerEvents: 'none'}} />;
};

export const Film: React.FC = () => (
  <AbsoluteFill style={{background: color.canvas}}>
    <Scenes />
    <Flash />
    <Captions />
    <Audio src={staticFile('score.wav')} volume={0.34} />
    {LINES.map((line) => (
      <Sequence key={line.id} from={sec(line.start)} durationInFrames={sec(line.duration) + 15} layout="none" name={`VO ${line.id}`}>
        <Audio src={staticFile(`vo/${line.id}.wav`)} volume={1} />
      </Sequence>
    ))}
    {SFX.map((cue, index) => (
      <Sequence key={index} from={sec(cue.at)} durationInFrames={90} layout="none">
        <Audio src={staticFile(`sfx/${cue.name}.wav`)} volume={(cue.volume ?? 0.5) * 0.7} />
      </Sequence>
    ))}
  </AbsoluteFill>
);

export {TOTAL_FRAMES};
