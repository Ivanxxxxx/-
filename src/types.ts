export type SceneType = 'round' | 'long' | 'meeting' | 'auditorium';
export type TableShape = 'round' | 'rect' | 'theater' | 'stage';
export type SeatRole = 'host' | 'guest';
export type DoorKind = 'single' | 'double' | 'triple' | 'four';

/** 区域划分：半透明色块，用于大会堂/会议室的功能分区 */
export interface Zone {
  id: string;
  /** 左上角坐标 */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  color: string;
  rotation: number;
}

/** 素材类型（装饰物，不含座位） */
export type DecorKind =
  | 'podium' | 'screen' | 'backdrop' | 'column' | 'plant'
  | 'buffet' | 'dance' | 'sign' | 'sofa' | 'cake' | 'custom';

export interface Decor {
  id: string;
  kind: DecorKind;
  /** 中心点坐标 */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  label?: string;
  color?: string;
  /** 自定义上传图片（base64） */
  dataUrl?: string;
}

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
  zones: Zone[];
  decors: Decor[];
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

export const SCENE_DESC: Record<SceneType, string> = {
  round: '多桌并排，主桌居中，圆形环位',
  long: '长条桌，主位在桌首，两侧宾客交替',
  meeting: '会议长桌 / 圆桌议事，领导位在端头',
  auditorium: '舞台主席台 + 台下分区观众席',
};

export const SHAPE_LABEL: Record<TableShape, string> = {
  round: '圆桌',
  rect: '长桌',
  theater: '剧院式',
  stage: '舞台',
};

export const DECOR_LABEL: Record<DecorKind, string> = {
  podium: '讲台',
  screen: 'LED 屏',
  backdrop: '舞台背景',
  column: '立柱',
  plant: '绿植',
  buffet: '自助餐台',
  dance: '舞池',
  sign: '指示牌',
  sofa: '沙发',
  cake: '香槟塔',
  custom: '自定义图片',
};

/** 分区可选颜色 */
export const ZONE_COLORS: { name: string; value: string }[] = [
  { name: '主宾红', value: '#c1604a' },
  { name: '舞台金', value: '#b8892f' },
  { name: '观众蓝', value: '#4b7aa8' },
  { name: '媒体灰', value: '#6b7280' },
  { name: '签到绿', value: '#5b8261' },
  { name: '合作紫', value: '#7c6ba3' },
];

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
  { name: '香槟金', top: '#f7ecd6', bottom: '#e8d3ad', border: '#b99660' },
  { name: '宴会红', top: '#f7e5e2', bottom: '#e9cbc7', border: '#b9857e' },
  { name: '胡桃木', top: '#d8b78e', bottom: '#bd9668', border: '#8d6c44' },
  { name: '石墨灰', top: '#c9ccd1', bottom: '#aeb2b8', border: '#787d84' },
];

/** 画布背景色板：按浅色 / 深色 / 彩色分组，另可自定义取色 */
export const CANVAS_COLOR_GROUPS: { name: string; colors: { name: string; value: string }[] }[] = [
  {
    name: '浅色场地',
    colors: [
      { name: '暖灰', value: '#dcd9d0' },
      { name: '瓷白', value: '#f5f4f0' },
      { name: '冷白', value: '#eef0f2' },
      { name: '米黄', value: '#eee6d6' },
      { name: '沙金', value: '#ecdfc4' },
      { name: '雾蓝', value: '#dde6ef' },
      { name: '青瓷', value: '#d9e8e4' },
      { name: '苔绿', value: '#e2ebe0' },
      { name: '藕荷', value: '#ece4ec' },
      { name: '樱粉', value: '#f6e4e2' },
      { name: '浅杏', value: '#f7ecdd' },
      { name: '淡紫', value: '#e7e5f3' },
    ],
  },
  {
    name: '深色场地',
    colors: [
      { name: '墨黑', value: '#1c1d20' },
      { name: '深灰', value: '#33363a' },
      { name: '墨绿', value: '#2c3a33' },
      { name: '深蓝', value: '#1e2a38' },
      { name: '夜幕', value: '#232733' },
      { name: '酒红', value: '#3a2429' },
      { name: '深棕', value: '#3a2f26' },
      { name: '藏青', value: '#1b2436' },
    ],
  },
  {
    name: '彩色场地',
    colors: [
      { name: '雾霾蓝', value: '#b9c8d6' },
      { name: '灰豆绿', value: '#b8c6b2' },
      { name: '陶土', value: '#d8b8a8' },
      { name: '灰紫', value: '#c7bfd4' },
    ],
  },
];

export const CANVAS_COLORS: { name: string; value: string }[] = CANVAS_COLOR_GROUPS.flatMap((g) => g.colors);

export const uid = () => Math.random().toString(36).slice(2, 10);
