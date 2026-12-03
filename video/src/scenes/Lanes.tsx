import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {ACCOUNTS, Mark} from '../components/Marks';
import {appear, clamp, lerp} from '../motion';
import {color, fontFamily, shadow} from '../theme';
import {sec, T} from '../timeline';

const IPS = [
  ['🇺🇸', '98.56.211.47', 'New York'],
  ['🇺🇸', '71.183.40.122', 'Chicago'],
  ['🇺🇸', '24.162.93.15', 'Austin'],
  ['🇩🇪', '91.64.17.203', 'Berlin'],
  ['🇺🇸', '73.142.18.201', 'Dallas'],
];
const TEAL = '#0aa894';

/** The payoff of "its own static home IP": every account on its own lane to its own IP. */
export const Lanes: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const at = sec(T.lanes);
  const fadeIn = interpolate(frame, [at, at + 6], [0, 1], clamp);
  const fadeOut = interpolate(frame, [sec(T.more) - 6, sec(T.more)], [1, 0], clamp);
  return (
    <AbsoluteFill style={{background: color.canvas, fontFamily, opacity: fadeIn * fadeOut}}>
      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
        {ACCOUNTS.map((_, index) => {
          const y = 190 + index * 150;
          const draw = interpolate(frame, [at + 2 + index * 2, at + 14 + index * 2], [0, 1], clamp);
          return (
            <g key={index}>
              <line x1={770} y1={y} x2={1150} y2={y} stroke="#cfd3d8" strokeWidth={3} />
              <line x1={770} y1={y} x2={lerp(770, 1150, draw)} y2={y} stroke={TEAL} strokeWidth={4} strokeDasharray="12 16" strokeDashoffset={-frame * 3} />
            </g>
          );
        })}
      </svg>
      {ACCOUNTS.map((account, index) => {
        const y = 190 + index * 150;
        const show = appear(frame, fps, at + index * 2);
        const pill = appear(frame, fps, at + 10 + index * 2);
        const [flag, ip, city] = IPS[index];
        return (
          <div key={index}>
            <div
              style={{
                position: 'absolute',
                left: 470,
                top: y - 38,
                width: 300,
                height: 76,
                borderRadius: 18,
                background: '#fff',
                boxShadow: shadow.soft,
                border: `1px solid ${color.hairline}`,
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                padding: '0 20px',
                opacity: show,
                transform: `translateX(${lerp(-40, 0, show)}px)`,
              }}
            >
              <Mark brand={account.brand} size={38} />
              <div>
                <div style={{fontSize: 23, fontWeight: 600, letterSpacing: '-0.02em', color: color.ink}}>{account.label}</div>
                <div style={{fontSize: 16, color: color.steel}}>{`${account.brand === 'chatgpt' ? 'ChatGPT' : account.brand === 'codex' ? 'Codex' : 'Claude'} ${account.plan}`}</div>
              </div>
            </div>
            <div
              style={{
                position: 'absolute',
                left: 1150,
                top: y - 32,
                height: 64,
                padding: '0 24px',
                borderRadius: 32,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                background: '#e9f7f4',
                border: `2px solid ${TEAL}`,
                opacity: pill,
                transform: `scale(${lerp(0.7, 1, pill)})`,
                transformOrigin: 'left center',
              }}
            >
              <span style={{fontSize: 26}}>{flag}</span>
              <span style={{fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 26, color: color.ink}}>{ip}</span>
              <span style={{fontSize: 17, color: color.steel}}>{city}</span>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
