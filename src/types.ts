export type SceneType = 'round' | 'long' | 'meeting' | 'auditorium';
export type TableShape = 'round' | 'rect' | 'theater';
export type SeatRole = 'host' | 'guest';
export type DoorKind = 'single' | 'double' | 'triple' | 'four';

export interface Seat {
  id: string;
  index: number;
  /** 相对桌子中心的坐标（未旋转） */
  ax: number;
  ay: number;
  role: SeatRole;
  /** 接待礼仪位次标签，如 主位/主宾/三宾 */
  etiquette: string;
  personId: string | null;
}

export interface TableItem {
  id: string;
  name: string;
  shape: TableShape;
  /** 画布坐标，桌子中心点 */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  seats: Seat[];
  locked: boolean;
  zone: string;
  /** 桌子填充色，不填使用主题默认 */
  color?: string;
}

export interface Door {
  id: string;
  x: number;
  y: number;
  side: 'top' | 'bottom' | 'left' | 'right';
  kind: DoorKind;
  label: string;
  /** 门扇总宽度（px），不填按 kind 自动计算 */
  width?: number;
}

export interface Person {
  id: string;
  name: string;
  title: string;
  org: string;
  /** 职务权重，数值越大排位越靠前 */
  rank: number;
  tags: string[];
  note: string;
  gender?: '男' | '女';
}

export interface FloorPlan {
  /** base64 图片 */
  dataUrl: string;
  width: number;
  height: number;
  /** 图片显示在画布上的左上角与尺寸 */
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
}

export interface Plan {
  id: string;
  name: string;
  scene: SceneType;
  tables: TableItem[];
  doors: Door[];
  floorPlan?: FloorPlan;
  /** 画布背景色，不填使用主题默认 */
  backgroundColor?: string;
  createdAt: number;
  updatedAt: number;
}

/** 位次标签：主位=1号位，右手2号位、左手3号位，左右交替依次编号 */
export const seatLabel = (n: number): string => (n === 1 ? '主位' : `${n}号位`);

export interface ProjectData {
  name: string;
  people: Person[];
  plans: Plan[];
  activePlanId: string;
  canvas: { w: number; h: number };
}

export const ROLE_LABEL: Record<SeatRole, string> = {
  host: '主位',
  guest: '宾客',
};

export const ROLE_COLOR: Record<SeatRole, string> = {
  host: '#d97757',
  guest: '#b0aea5',
};

export const DOOR_KIND_LABEL: Record<DoorKind, string> = {
  single: '单开门',
  double: '双开门',
  triple: '三开门',
  four: '四开门',
};

export const SCENE_LABEL: Record<SceneType, string> = {
  round: '圆桌宴会',
  long: '长桌宴请',
  meeting: '会议室',
  auditorium: '大会堂',
};

/**
 * 高对比配色主题：
 * 画布背景走「浅灰暖调」，桌子走「纯白 + 深色描边」，
 * 名牌走「白底深字 + 清晰边框」，保证三者互相区分。
 */
export const THEME = {
  /** 画布背景：比桌子深一个层次，保证白色桌子与浅色名牌都能凸显 */
  canvasBg: '#dcd9d0',
  /** 网格线 */
  gridLine: 'rgba(120, 113, 108, 0.14)',
  /** 桌子填充（顶面） */
  tableTop: '#fdfcf9',
  /** 桌子填充（底面渐变） */
  tableBottom: '#ece8e0',
  /** 桌子描边 */
  tableBorder: '#a8a29e',
  /** 桌子文字 */
  tableText: '#292524',
  /** 名牌底色 */
  badgeBg: '#ffffff',
  /** 名牌描边 */
  badgeBorder: '#78716c',
  /** 名牌文字 */
  badgeText: '#1c1917',
  /** 位次标签颜色 */
  badgeLabel: '#57534e',
  /** 空座位 */
  emptySeat: '#d6d3cc',
} as const;

/** 桌子可选颜色（顶面 / 底面） */
export const TABLE_COLORS: { name: string; top: string; bottom: string; border: string }[] = [
  { name: '象牙白', top: '#fdfcf9', bottom: '#ece8e0', border: '#a8a29e' },
  { name: '暖沙', top: '#f7efe3', bottom: '#e8dcc9', border: '#b09a78' },
  { name: '雾蓝', top: '#e9f0f7', bottom: '#d5e2ee', border: '#7d97ad' },
  { name: '苔绿', top: '#eaf0e6', bottom: '#d7e3d0', border: '#89a07c' },
  { name: '藕粉', top: '#f8eceb', bottom: '#edd9d7', border: '#b98f8c' },
  { name: '灰紫', top: '#efecf4', bottom: '#ddd7e6', border: '#9286a6' },
];

/** 画布背景可选颜色 */
export const CANVAS_COLORS: { name: string; value: string }[] = [
  { name: '暖灰', value: '#dcd9d0' },
  { name: '冷白', value: '#eef0f2' },
  { name: '浅蓝', value: '#dde6ef' },
  { name: '米黄', value: '#eee6d6' },
  { name: '墨绿', value: '#2f3a35' },
  { name: '深灰', value: '#33363a' },
];

export const uid = () => Math.random().toString(36).slice(2, 10);
