/**
 * 主题推导：根据画布背景色自动生成一整套可读配色。
 * 目标：背景变化时，桌面 / 桌名 / 名牌 / 位次 / 空位 / 网格线全部跟着变，且对比度足够。
 */

export interface ThemeTokens {
  /** 画布背景 */
  canvasBg: string;
  /** 网格点颜色 */
  gridLine: string;
  /** 桌面填充（上/下渐变） */
  tableTop: string;
  tableBottom: string;
  /** 桌子描边 */
  tableBorder: string;
  /** 桌名 / 桌内文字 */
  tableText: string;
  /** 桌内次要文字（如 N 座） */
  tableSubText: string;
  /** 名牌底色 / 描边 / 文字 / 位次文字 */
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  badgeLabel: string;
  /** 空座位 */
  emptySeatBg: string;
  emptySeatBorder: string;
  emptySeatText: string;
  /** 区域色块透明度后缀（两位十六进制） */
  zoneAlpha: string;
  isDark: boolean;
}

function expand(hex: string): string {
  const h = hex.replace('#', '').trim();
  if (h.length === 3) return h.split('').map((c) => c + c).join('');
  return h.length >= 6 ? h.slice(0, 6) : '000000';
}

export function parseHex(hex: string): [number, number, number] {
  const h = expand(hex);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function toHex(r: number, g: number, b: number): string {
  const f = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}

/** 相对亮度（WCAG） */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 对比度 1~21 */
export function contrast(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** 混色：t=0 取 a，t=1 取 b */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/** 在给定底色上选一个对比最强的文字色（深墨 / 暖白） */
export function textOn(bg: string): string {
  return contrast(bg, '#1c1917') >= contrast(bg, '#faf7f0') ? '#1c1917' : '#faf7f0';
}

const LIGHT: ThemeTokens = {
  canvasBg: '#dcd9d0',
  gridLine: 'rgba(120, 113, 108, 0.22)',
  tableTop: '#fdfcf9',
  tableBottom: '#ece8e0',
  tableBorder: '#9c948a',
  tableText: '#221f1c',
  tableSubText: '#6f675e',
  badgeBg: '#ffffff',
  badgeBorder: '#6f675e',
  badgeText: '#17130f',
  badgeLabel: '#5b5347',
  emptySeatBg: 'rgba(255, 255, 255, 0.62)',
  emptySeatBorder: '#b9b1a5',
  emptySeatText: '#7a7267',
  zoneAlpha: '12',
  isDark: false,
};

const DARK: ThemeTokens = {
  canvasBg: '#1f2023',
  gridLine: 'rgba(255, 255, 255, 0.12)',
  /** 深色场地：桌面切成暖砂色（比纯白柔和），白色名牌压在上面更跳 */
  tableTop: '#f2ebdd',
  tableBottom: '#ddd2bf',
  tableBorder: '#9b9282',
  tableText: '#221f1c',
  tableSubText: '#6f675e',
  badgeBg: '#fffdf8',
  badgeBorder: '#b3a795',
  badgeText: '#17130f',
  badgeLabel: '#5b5347',
  emptySeatBg: 'rgba(255, 255, 255, 0.16)',
  emptySeatBorder: 'rgba(255, 255, 255, 0.34)',
  emptySeatText: 'rgba(255, 255, 255, 0.66)',
  zoneAlpha: '20',
  isDark: true,
};

/**
 * 由背景色推导主题。
 * 深色背景：桌面保持暖白（与背景形成强对比），但描边、名牌、空位、网格整体切到深色模式；
 * 浅色背景：桌面纯白 + 深描边，名牌白底深字。
 */
export function deriveTheme(bg?: string): ThemeTokens {
  const base = bg ?? LIGHT.canvasBg;
  const L = luminance(base);
  // 亮度阈值：低于 0.30 视为深色场地（墨黑/深蓝/墨绿/酒红等）
  if (L >= 0.30) {
    // 浅色背景：根据背景色微调描边深浅，保证桌面轮廓始终看得见
    const border = contrast(base, '#9c948a') < 1.5 ? mix(base, '#000000', 0.42) : '#9c948a';
    return { ...LIGHT, canvasBg: base, tableBorder: border };
  }
  // 深色背景
  return {
    ...DARK,
    canvasBg: base,
    gridLine: `rgba(255, 255, 255, ${L < 0.06 ? 0.14 : 0.1})`,
    // 桌沿用背景提亮后的浅描边：桌面在深色场地上有清晰的轮廓
    tableBorder: mix(base, '#ffffff', 0.46),
    zoneAlpha: '22',
  };
}
