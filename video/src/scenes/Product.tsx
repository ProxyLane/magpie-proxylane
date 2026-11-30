import {AbsoluteFill, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {appear, clamp, easeInOut, lerp, SMOOTH} from '../motion';
import {color, fontFamily, shadow} from '../theme';
import {FPS, sec, T} from '../timeline';

/** The recording is the plugin page at 1280x800 CSS pixels, captured at 1.5x. */
const PAGE = {w: 1280, h: 800, scale: 1.5};
/** The window shows the page's 1000px content column. */
const VIEW = {w: 1300, h: 800, css: 1000};
const BASE = VIEW.w / VIEW.css;

type Clip = {from: number; to: number; at: number; rate?: number};
type Shot = {t: number; x: number; y: number; zoom: number};

/** Film seconds to recording seconds: the waits for sign-in and the order are cut out. */
const CLIPS: Clip[] = [
  {from: T.reveal, to: T.connect, at: 0.6},
  {from: T.connect, to: T.give, at: 3.7},
  {from: T.give, to: T.give + 0.6, at: 13.9},
  {from: T.give + 0.6, to: T.lanes, at: 17.25, rate: 0.8},
  {from: T.buy, to: T.labels, at: 22.2, rate: 1.45},
  {from: T.labels, to: T.end, at: 28.4, rate: 0.75},
];

/** Where the camera looks, in page CSS pixels, and how close. */
const SHOTS: Shot[] = [
  {t: T.reveal, x: 640, y: 330, zoom: 1},
  {t: T.reveal + 1.4, x: 640, y: 300, zoom: 1},
  {t: T.reveal + 2.6, x: 760, y: 250, zoom: 1.55},
  {t: T.connect - 0.2, x: 760, y: 250, zoom: 1.55},
  {t: T.connect + 0.6, x: 900, y: 150, zoom: 1.35},
  {t: T.give + 0.4, x: 900, y: 160, zoom: 1.3},
  {t: T.give + 1.2, x: 780, y: 240, zoom: 1.5},
  {t: T.lanes, x: 780, y: 240, zoom: 1.5},
  {t: T.buy, x: 760, y: 420, zoom: 1.15},
  {t: T.buy + 1.4, x: 860, y: 560, zoom: 1.45},
  {t: T.labels - 0.3, x: 880, y: 590, zoom: 1.55},
  {t: T.labels + 0.6, x: 640, y: 300, zoom: 1.04},
  {t: T.end, x: 640, y: 280, zoom: 1.1},
];

const camera = (seconds: number): Shot => {
  const next = SHOTS.findIndex((s) => s.t > seconds);
  if (next <= 0) {
    return next === 0 ? SHOTS[0] : SHOTS[SHOTS.length - 1];
  }
  const a = SHOTS[next - 1];
  const b = SHOTS[next];
  const p = easeInOut(Math.min(1, Math.max(0, (seconds - a.t) / (b.t - a.t))));
  return {t: seconds, x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), zoom: lerp(a.zoom, b.zoom, p)};
};

/** The magpie window with the plugin's real recording, cut and framed by a moving camera. */
export const Product: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const seconds = frame / FPS;
  const enter = appear(frame, fps, sec(T.reveal), SMOOTH);
  const cam = camera(seconds);
  const k = BASE * cam.zoom;
  const left = Math.min(0, Math.max(VIEW.w - PAGE.w * k, VIEW.w / 2 - cam.x * k));
  const top = Math.min(0, Math.max(VIEW.h - PAGE.h * k, VIEW.h / 2 - cam.y * k));
  const leave = interpolate(frame, [sec(T.end) - 8, sec(T.end) + 6], [1, 0], clamp);

  return (
    <AbsoluteFill style={{background: color.canvas, fontFamily}}>
      <AbsoluteFill
        style={{
          background: 'radial-gradient(1200px 600px at 50% 0%, #ffffff 0%, rgba(255,255,255,0) 70%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: (1920 - VIEW.w) / 2,
          top: 54,
          width: VIEW.w,
          perspective: 1800,
          opacity: leave,
        }}
      >
        <div
          style={{
            borderRadius: 18,
            overflow: 'hidden',
            background: '#fff',
            border: `1px solid ${color.hairline}`,
            boxShadow: shadow.lifted,
            transform: `translateY(${lerp(260, 0, enter)}px) rotateX(${lerp(28, 0, enter)}deg) scale(${lerp(0.86, 1, enter) * lerp(1, 0.96, 1 - leave)})`,
            transformOrigin: '50% 100%',
          }}
        >
          <div style={{height: 42, background: '#eef0f3', borderBottom: `1px solid ${color.hairline}`, display: 'flex', alignItems: 'center', gap: 9, padding: '0 18px', color: color.steel, fontSize: 16}}>
            {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
              <i key={c} style={{width: 13, height: 13, borderRadius: 7, background: c}} />
            ))}
            <span style={{marginLeft: 16}}>magpie › Plugins › ProxyLane</span>
          </div>
          <div style={{position: 'relative', width: VIEW.w, height: VIEW.h, overflow: 'hidden', background: '#fff'}}>
            {CLIPS.map((clip, index) => (
              <Sequence key={index} from={sec(clip.from)} durationInFrames={Math.max(1, sec(clip.to) - sec(clip.from))} layout="none">
                <div style={{position: 'absolute', left, top, width: PAGE.w * k, height: PAGE.h * k}}>
                  <OffthreadVideo src={staticFile('clean.mp4')} startFrom={sec(clip.at)} playbackRate={clip.rate ?? 1} muted style={{width: '100%', height: '100%'}} />
                </div>
              </Sequence>
            ))}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
