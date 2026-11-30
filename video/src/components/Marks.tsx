import {fontFamily} from '../theme';

/** Provider marks as the plugin draws them: a coloured tile with a letter. */
export const BRANDS = {
  claude: {color: '#d97757', letter: 'C', name: 'Claude'},
  codex: {color: '#111418', letter: 'X', name: 'Codex'},
  chatgpt: {color: '#10a37f', letter: 'G', name: 'ChatGPT'},
} as const;

export type Brand = keyof typeof BRANDS;

export const Mark: React.FC<{brand: Brand; size?: number; ring?: boolean}> = ({brand, size = 34, ring = false}) => {
  const b = BRANDS[brand];
  return (
    <span
      style={{
        display: 'inline-grid',
        placeItems: 'center',
        width: size,
        height: size,
        borderRadius: size * 0.28,
        background: b.color,
        color: '#fff',
        fontFamily,
        fontWeight: 700,
        fontSize: size * 0.56,
        boxShadow: ring ? '0 0 0 1.5px rgba(255,255,255,0.28)' : undefined,
        flex: 'none',
      }}
    >
      {b.letter}
    </span>
  );
};

/** The five demo accounts, as named in magpie. */
export const ACCOUNTS: {brand: Brand; label: string; plan: string}[] = [
  {brand: 'claude', label: 'Design laptop', plan: 'Max'},
  {brand: 'claude', label: 'Agent server', plan: 'Max'},
  {brand: 'codex', label: 'Agent server', plan: 'Pro'},
  {brand: 'chatgpt', label: 'Support team', plan: 'Plus'},
  {brand: 'claude', label: 'Intern', plan: 'Pro'},
];

/** ProxyLane's mark, from the plugin's icon. */
export const Logo: React.FC<{size?: number; light?: boolean}> = ({size = 56, light = false}) => (
  <svg width={size} height={size} viewBox="0 0 40 40">
    <rect width="40" height="40" rx="9" fill={light ? '#f2f4f7' : '#1b1b1b'} />
    <path d="M10 30V10h9c9 0 9 13 0 13h-9m10 7h10M26 10h4" fill="none" stroke={light ? '#0c0f14' : '#fff'} strokeWidth="2.5" />
  </svg>
);
