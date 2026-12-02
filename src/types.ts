export type SceneType = 'round' | 'long' | 'meeting' | 'auditorium';
export type TableShape = 'round' | 'rect' | 'theater';
export type SeatRole = 'host' | 'chief' | 'deputy' | 'companion' | 'guest';

export interface Seat {
  id: string;
  index: number;
  /** 相对桌子中心的坐标（未旋转） */
  ax: number;
  ay: number;
  role: SeatRole;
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
}

export interface Door {
  id: string;
  x: number;
  y: number;
  side: 'top' | 'bottom' | 'left' | 'right';
  label: string;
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

export interface Plan {
  id: string;
  name: string;
  scene: SceneType;
  tables: TableItem[];
  doors: Door[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectData {
  name: string;
  people: Person[];
  plans: Plan[];
  activePlanId: string;
  canvas: { w: number; h: number };
}

export const ROLE_LABEL: Record<SeatRole, string> = {
  host: '主位',
  chief: '主宾',
  deputy: '副主宾',
  companion: '主陪',
  guest: '宾客',
};

export const ROLE_COLOR: Record<SeatRole, string> = {
  host: '#d97757',
  chief: '#b8860b',
  deputy: '#6a9bcc',
  companion: '#788c5d',
  guest: '#b0aea5',
};

export const SCENE_LABEL: Record<SceneType, string> = {
  round: '圆桌宴会',
  long: '长桌宴请',
  meeting: '会议室',
  auditorium: '大会堂',
};

export const uid = () => Math.random().toString(36).slice(2, 10);
