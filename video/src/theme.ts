import {loadFont} from '@remotion/fonts';
import {staticFile} from 'remotion';

/** Brand tokens pulled from public/assets/app.css and DESIGN.md. */
export const color = {
  ink: '#1b1b1b',
  marble: '#ffffff',
  canvas: '#eaeaea',
  steel: '#60646c',
  ash: '#7c7c7c',
  hairline: '#e0e1e6',
  grid: '#d8dadc',
  teal: '#087f79',
  forest: '#19a05f',
  deepTeal: '#0d7f8c',
  mint: '#00f2e6',
  status: '#10936c',
  moss: '#8dc63f',
  sky: '#00b9f1',
  alert: '#d9473f',
  alertSoft: '#fbeceb',
  mintSoft: '#edf8f3',
} as const;

/** The announcement-bar gradient, the brand's one chromatic signal. */
export const brandGradient = `linear-gradient(100deg, ${color.forest}, ${color.deepTeal})`;

export const shadow = {
  card: '0 4px 20px rgba(0, 0, 0, 0.15)',
  lifted: '0 30px 60px -20px rgba(27, 27, 27, 0.35), 0 4px 20px rgba(0, 0, 0, 0.12)',
  soft: '0 18px 40px -18px rgba(27, 27, 27, 0.28)',
} as const;

export const fontFamily = 'Inter';

loadFont({family: fontFamily, url: staticFile('inter-latin.woff2'), weight: '100 900'});

export const display = {
  fontFamily,
  fontWeight: 600,
  letterSpacing: '-0.05em',
  lineHeight: 1,
  color: color.ink,
} as const;
