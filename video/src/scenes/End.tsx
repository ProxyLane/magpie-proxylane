import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {appear, clamp, HEAVY, lerp} from '../motion';
import {color, fontFamily} from '../theme';
import {sec, T, wordAt} from '../timeline';

/** End card: the promise, the one-line install, where to get IPs. */
export const End: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const at = sec(T.end);
  const logo = appear(frame, fps, at, HEAVY);
  const one = appear(frame, fps, sec(wordAt('end', 0)) - 2);
  const two = appear(frame, fps, sec(wordAt('end', 2)) - 2);
  const cmd = appear(frame, fps, sec(wordAt('end', 4)) + 2);
  const fade = interpolate(frame, [at, at + 8], [0, 1], clamp);
  return (
    <AbsoluteFill style={{background: color.marble, fontFamily, alignItems: 'center', justifyContent: 'center', opacity: fade}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 18, opacity: logo, transform: `scale(${lerp(0.8, 1, logo)})`}}>
        <Img src={staticFile('proxylane-logo.png')} style={{height: 132, marginLeft: -24}} />
        <span style={{fontSize: 46, fontWeight: 400, color: color.ash, marginLeft: -22}}>× magpie</span>
      </div>
      <div style={{marginTop: 46, fontSize: 112, fontWeight: 700, letterSpacing: '-0.055em', lineHeight: 1, color: color.ink, display: 'flex', gap: 28}}>
        <span style={{opacity: one, transform: `translateY(${lerp(30, 0, one)}px)`}}>One account</span>
        <span style={{opacity: two, transform: `translateY(${lerp(30, 0, two)}px)`, color: color.teal}}>One IP</span>
      </div>
      <div
        style={{
          marginTop: 56,
          padding: '22px 34px',
          borderRadius: 16,
          background: '#0c0f14',
          color: '#f2f4f7',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 34,
          opacity: cmd,
          transform: `translateY(${lerp(20, 0, cmd)}px)`,
        }}
      >
        <span style={{color: '#00e5c8'}}>$</span> magpie plugin add magpie-proxylane
      </div>
      <div style={{marginTop: 30, fontSize: 26, color: color.steel, opacity: cmd}}>Clean static IPs · proxylane.dev/go/magpie</div>
    </AbsoluteFill>
  );
};
