import type { Decor } from '../types';

export const DECOR_COLOR: Record<string, string> = {
  podium: '#8a6a4a', screen: '#2c3440', backdrop: '#6b4d5a', column: '#b9ae9c',
  plant: '#5b8261', buffet: '#a98a63', dance: '#7c6ba3', sign: '#5b6b7a',
  sofa: '#8a7f72', cake: '#c9a227', custom: '#8a8a8a',
};

/** 素材图形：统一 100×100 视图，按素材类型绘制 */
export default function DecorGlyph({ decor }: { decor: Decor }) {
  if (decor.kind === 'custom' && decor.dataUrl) {
    return <img src={decor.dataUrl} alt={decor.label ?? '素材'} draggable={false} className="h-full w-full select-none object-contain" />;
  }
  const c = decor.color ?? DECOR_COLOR[decor.kind] ?? '#8a8a8a';
  const common = { width: '100%', height: '100%', display: 'block' } as const;
  const stroke = '#ffffff';
  switch (decor.kind) {
    case 'podium':
      return (
        <svg viewBox="0 0 100 100" style={common} preserveAspectRatio="none">
          <rect x="18" y="90" width="64" height="6" rx="3" fill={c} opacity="0.55" />
          <path d="M28 88 L32 42 L68 42 L72 88 Z" fill={c} />
          <path d="M30 42 L36 20 L64 20 L70 42 Z" fill={c} opacity="0.85" />
          <rect x="36" y="28" width="28" height="3" rx="1.5" fill={stroke} opacity="0.5" />
        </svg>
      );
    case 'screen':
      return (
        <svg viewBox="0 0 100 100" style={common} preserveAspectRatio="none">
          <rect x="3" y="14" width="94" height="60" rx="5" fill={c} />
          <rect x="9" y="20" width="82" height="48" rx="3" fill={stroke} opacity="0.14" />
          <rect x="43" y="74" width="14" height="10" fill={c} />
          <rect x="28" y="84" width="44" height="5" rx="2.5" fill={c} />
        </svg>
      );
    case 'backdrop':
      return (
        <svg viewBox="0 0 100 100" style={common} preserveAspectRatio="none">
          <rect x="2" y="4" width="96" height="92" rx="4" fill={c} opacity="0.9" />
          <path d="M12 4 C22 40 22 62 12 96" fill="none" stroke={stroke} strokeWidth="3" opacity="0.22" />
          <path d="M88 4 C78 40 78 62 88 96" fill="none" stroke={stroke} strokeWidth="3" opacity="0.22" />
          <path d="M40 4 C46 40 46 62 40 96" fill="none" stroke={stroke} strokeWidth="2" opacity="0.12" />
        </svg>
      );
    case 'column':
      return (
        <svg viewBox="0 0 100 100" style={common}>
          <circle cx="50" cy="50" r="42" fill={c} opacity="0.9" />
          <circle cx="50" cy="50" r="30" fill="none" stroke={stroke} strokeWidth="4" opacity="0.35" />
          <circle cx="50" cy="50" r="14" fill={stroke} opacity="0.25" />
        </svg>
      );
    case 'plant':
      return (
        <svg viewBox="0 0 100 100" style={common}>
          <path d="M50 74V42" stroke={c} strokeWidth="4" />
          <ellipse cx="32" cy="40" rx="19" ry="10" transform="rotate(-28 32 40)" fill={c} opacity="0.75" />
          <ellipse cx="68" cy="40" rx="19" ry="10" transform="rotate(28 68 40)" fill={c} opacity="0.75" />
          <ellipse cx="50" cy="24" rx="10" ry="17" fill={c} />
          <path d="M30 74h40l-5 20H35z" fill="#a9825c" />
        </svg>
      );
    case 'buffet':
      return (
        <svg viewBox="0 0 100 100" style={common} preserveAspectRatio="none">
          <rect x="8" y="22" width="84" height="60" rx="5" fill={c} opacity="0.9" />
          <circle cx="30" cy="42" r="8" fill={stroke} opacity="0.65" />
          <circle cx="50" cy="42" r="8" fill={stroke} opacity="0.45" />
          <circle cx="70" cy="42" r="8" fill={stroke} opacity="0.65" />
          <rect x="20" y="58" width="60" height="4" rx="2" fill={stroke} opacity="0.5" />
          <rect x="20" y="66" width="44" height="4" rx="2" fill={stroke} opacity="0.35" />
        </svg>
      );
    case 'dance':
      return (
        <svg viewBox="0 0 100 100" style={common} preserveAspectRatio="none">
          <rect x="4" y="10" width="92" height="80" rx="8" fill={c} opacity="0.16" stroke={c} strokeWidth="3" strokeDasharray="7 5" />
          <circle cx="40" cy="72" r="7" fill={c} />
          <rect x="45" y="40" width="4" height="32" fill={c} />
          <path d="M49 40 L70 33 L70 42 L49 49 Z" fill={c} />
          <circle cx="68" cy="60" r="6" fill={c} opacity="0.65" />
        </svg>
      );
    case 'sign':
      return (
        <svg viewBox="0 0 100 100" style={common}>
          <rect x="44" y="66" width="9" height="30" rx="3" fill="#8b8378" />
          <rect x="10" y="10" width="80" height="58" rx="8" fill={c} />
          <rect x="22" y="26" width="56" height="6" rx="3" fill={stroke} opacity="0.75" />
          <rect x="22" y="40" width="40" height="6" rx="3" fill={stroke} opacity="0.5" />
        </svg>
      );
    case 'sofa':
      return (
        <svg viewBox="0 0 100 100" style={common} preserveAspectRatio="none">
          <rect x="6" y="46" width="88" height="34" rx="10" fill={c} opacity="0.9" />
          <rect x="14" y="26" width="72" height="26" rx="10" fill={c} />
          <rect x="16" y="50" width="32" height="20" rx="6" fill={stroke} opacity="0.2" />
          <rect x="52" y="50" width="32" height="20" rx="6" fill={stroke} opacity="0.2" />
        </svg>
      );
    case 'cake':
      return (
        <svg viewBox="0 0 100 100" style={common}>
          <path d="M28 92 L50 62 L72 92 Z" fill={c} opacity="0.45" />
          <rect x="38" y="52" width="24" height="34" rx="4" fill={c} opacity="0.75" />
          <rect x="32" y="40" width="36" height="16" rx="5" fill={c} />
          <rect x="40" y="26" width="20" height="16" rx="4" fill={c} opacity="0.85" />
          <circle cx="50" cy="20" r="5" fill={c} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 100 100" style={common}>
          <rect x="10" y="10" width="80" height="80" rx="10" fill={c} opacity="0.25" stroke={c} strokeWidth="3" strokeDasharray="6 4" />
        </svg>
      );
  }
}
