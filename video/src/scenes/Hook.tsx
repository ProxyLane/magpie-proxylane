import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {ACCOUNTS, Mark} from '../components/Marks';
import {appear, clamp, easeOut, lerp} from '../motion';
import {fontFamily} from '../theme';
import {sec, startOf, wordAt} from '../timeline';

const NIGHT = '#0c0f14';
const RED = '#ef4444';

/** Five accounts drift in, their lanes collapse into one shared IP, and the stamps land. */
export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const shared = sec(startOf('shared'));
  const banned = sec(wordAt('banned', 3));
  const collapse = interpolate(frame, [shared - 6, shared + 18], [0, 1], {...clamp, easing: easeOut});
  const shake = frame >= banned && frame < banned + 10 ? Math.sin(frame * 2.6) * (10 - (frame - banned)) * 0.9 : 0;
  const pill = appear(frame, fps, shared);
  const center = {x: 1260, y: 560};

  const words: {text: string; at: number; color?: string}[] = [
    {text: 'Five AI accounts', at: sec(startOf('five'))},
    {text: 'One shared IP', at: shared, color: RED},
    {text: 'Banned', at: banned, color: RED},
  ];
  const current = [...words].reverse().find((w) => frame >= w.at - 3) ?? words[0];
  const wordIn = appear(frame, fps, current.at - 3);

  return (
    <AbsoluteFill style={{background: NIGHT, fontFamily, overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          transform: `scale(${1.05 + frame / 900})`,
        }}
      />
      <div style={{position: 'absolute', left: 120, top: 380, width: 700}}>
        <div
          style={{
            fontSize: 104,
            fontWeight: 700,
            letterSpacing: '-0.05em',
            lineHeight: 1,
            color: current.color ?? '#f2f4f7',
            opacity: wordIn,
            transform: `translateY(${lerp(30, 0, wordIn)}px)`,
          }}
        >
          {current.text}
        </div>
      </div>

      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
        {ACCOUNTS.map((_, index) => {
          const y = 230 + index * 150;
          const start = {x: 900 + 230, y};
          const to = {x: lerp(1520, center.x + 120, collapse), y: lerp(y, center.y, collapse)};
          const show = appear(frame, fps, 4 + index * 4);
          return (
            <path
              key={index}
              d={`M${start.x} ${start.y} C ${start.x + 120} ${start.y}, ${to.x - 120} ${to.y}, ${to.x} ${to.y}`}
              stroke={collapse > 0.5 ? RED : '#2b3442'}
              strokeOpacity={0.9 * show}
              strokeWidth={3}
              strokeDasharray="10 14"
              strokeDashoffset={-frame * 3}
              fill="none"
            />
          );
        })}
      </svg>

      {ACCOUNTS.map((account, index) => {
        const show = appear(frame, fps, 4 + index * 4);
        const stamp = appear(frame, fps, banned + index * 2);
        return (
          <div
            key={index}
            style={{
              position: 'absolute',
              left: 900,
              top: 230 + index * 150 - 34,
              width: 230,
              height: 68,
              borderRadius: 16,
              background: '#151a22',
              border: `1.5px solid ${frame >= banned ? RED : '#273040'}`,
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '0 16px',
              opacity: show,
              transform: `translateX(${lerp(-60, 0, show) + shake}px)`,
              color: '#f2f4f7',
            }}
          >
            <Mark brand={account.brand} size={34} />
            <div style={{fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em', whiteSpace: 'nowrap'}}>{account.label}</div>
            {frame >= banned ? (
              <div
                style={{
                  position: 'absolute',
                  right: -18,
                  top: -14,
                  padding: '4px 10px',
                  borderRadius: 8,
                  background: RED,
                  fontSize: 15,
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  transform: `rotate(-8deg) scale(${lerp(1.8, 1, stamp)})`,
                  opacity: stamp,
                }}
              >
                SUSPENDED
              </div>
            ) : null}
          </div>
        );
      })}

      <div
        style={{
          position: 'absolute',
          left: center.x + 120,
          top: center.y - 36,
          height: 72,
          padding: '0 28px',
          borderRadius: 36,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          background: '#2a1215',
          border: `2px solid ${RED}`,
          color: '#fde2e2',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 28,
          opacity: pill,
          transform: `scale(${lerp(0.6, 1, pill) + (frame >= banned ? Math.sin((frame - banned) / 3) * 0.02 : 0)})`,
          transformOrigin: 'left center',
          boxShadow: `0 0 ${40 * collapse}px rgba(239,68,68,.35)`,
        }}
      >
        <span style={{width: 12, height: 12, borderRadius: 6, background: RED}} />
        45.86.12.40
      </div>
    </AbsoluteFill>
  );
};
