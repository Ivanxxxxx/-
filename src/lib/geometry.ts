import type { Decor, Door, SceneType, Seat, TableItem, TableShape, Zone } from '../types';
import { seatLabel, uid } from '../types';

/** 每个名牌需要的最小间距（圆桌按弧长，方桌按横向） */
export const SEAT_ARC = 96;
/** 名牌相对桌边外扩距离 */
export const SEAT_OFFSET = 30;
/** 剧院式 / 舞台座位行距 */
export const SEAT_ROW_H = 84;

/** 从位次标签中解析数字：主位=1，"N号位"=N */
export function seatOrderNumber(seat: Seat): number {
  if (seat.role === 'host') return 1;
  const m = seat.etiquette.match(/(\d+)/);
  return m ? Number(m[1]) : 999;
}

/** 按位次排序座位（1号位、2号位…） */
export function orderedSeats(table: TableItem): Seat[] {
  return [...table.seats].sort((a, b) => seatOrderNumber(a) - seatOrderNumber(b) || a.index - b.index);
}

/** 场景 → 默认桌型：圆桌=round，长桌/会议=rect，大会堂=theater（舞台需单独添加） */
export function sceneToShape(scene: SceneType): TableShape {
  return scene === 'auditorium' ? 'theater' : scene === 'round' ? 'round' : 'rect';
}

/** 桌型默认尺寸（不含人数自适应） */
export function shapeSize(shape: TableShape): { w: number; h: number } {
  if (shape === 'round') return { w: 150, h: 150 };
  if (shape === 'stage') return { w: 760, h: 240 };
  if (shape === 'theater') return { w: 520, h: 260 };
  return { w: 300, h: 110 };
}

/** 主席台排几排：人数决定目标排数，桌子高度限制实际排数 */
function stageRowCount(n: number, h: number): number {
  const desired = n <= 9 ? 1 : n <= 18 ? 2 : 3;
  const maxRows = Math.max(1, Math.floor((h - 120) / 74));
  return Math.max(1, Math.min(desired, maxRows));
}

/**
 * 按人数计算合适桌径（保证名牌不重叠）：
 * - 圆桌：圆周需容纳 n 个名牌
 * - 长桌：两侧 + 两端，按每侧人数计算桌长
 * - 剧院式：每行最多 10 人，行数决定高度
 * - 舞台：主席台按 1~3 排，桌宽按每排人数
 */
export function autoTableSize(shape: TableShape, count: number): { w: number; h: number } {
  const n = Math.max(1, count);
  if (shape === 'round') {
    const badgeRadius = Math.max(88, (n * SEAT_ARC) / (Math.PI * 2));
    const d = Math.max(150, Math.round((badgeRadius - SEAT_OFFSET) * 2));
    return { w: d, h: d };
  }
  if (shape === 'stage') {
    const rows = n <= 9 ? 1 : n <= 18 ? 2 : 3;
    const perRow = Math.ceil(n / rows);
    return { w: Math.max(560, perRow * 118 + 150), h: Math.max(230, rows * 78 + 140) };
  }
  if (shape === 'theater') {
    const perRow = Math.min(10, n);
    const rows = Math.ceil(n / perRow);
    return { w: Math.max(340, perRow * SEAT_ARC + 44), h: Math.max(190, rows * SEAT_ROW_H + 44) };
  }
  const sideN = n >= 4 ? n - 2 : n;
  const perSide = Math.ceil(sideN / 2);
  return { w: Math.max(280, perSide * SEAT_ARC + 110), h: Math.max(110, 120) };
}

/**
 * 生成座位布局（相对桌子中心的本地坐标），数组顺序即「位次顺序」：
 * - 圆桌：从正上方开始顺时针
 * - 长桌：桌首 → 两侧右手位/左手位交替 → 桌尾
 * - 剧院式：前排从左到右逐排
 * - 舞台：第一排中间 → 右手 → 左手交替向外，再逐排向后
 */
export function makeSeats(shape: TableShape, w: number, h: number, count: number): Seat[] {
  const n = Math.max(1, count);
  const seats: Seat[] = [];
  const push = (ax: number, ay: number) => {
    seats.push({ id: uid(), index: seats.length, ax, ay, role: 'guest', etiquette: '', personId: null });
  };
  const centeredRow = (c: number, spacing: number) =>
    Array.from({ length: c }, (_, i) => (i - (c - 1) / 2) * spacing);

  if (shape === 'round') {
    const badgeR = Math.max(w / 2 + SEAT_OFFSET, (n * SEAT_ARC) / (Math.PI * 2));
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      push(Math.cos(angle) * badgeR, Math.sin(angle) * badgeR);
    }
    return seats;
  }

  if (shape === 'stage') {
    const rows = stageRowCount(n, h);
    const perRow = Math.ceil(n / rows);
    const spacing = (w - 156) / Math.max(1, perRow - 1);
    let placed = 0;
    for (let r = 0; r < rows && placed < n; r++) {
      const c = Math.min(perRow, n - placed);
      const rowY = h / 2 - 54 - r * 72;
      // 居中排布：1号位居中，2号位右手（屏幕右侧），3号位左手，交替向外
      const xs = centeredRow(c, spacing).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
      xs.forEach((x) => push(x, rowY));
      placed += c;
    }
    return seats;
  }

  if (shape === 'theater') {
    const maxRows = Math.max(1, Math.floor((h - 64) / SEAT_ROW_H));
    const perRow = Math.max(1, Math.ceil(n / maxRows));
    const rows = Math.ceil(n / perRow);
    const spacing = (w - 68) / Math.max(1, perRow - 1);
    let placed = 0;
    for (let r = 0; r < rows && placed < n; r++) {
      const y = rows === 1 ? 0 : -h / 2 + 36 + (r * (h - 72)) / (rows - 1);
      const c = Math.min(perRow, n - placed);
      centeredRow(c, spacing).forEach((x) => push(x, y));
      placed += c;
    }
    return seats;
  }

  // 长桌 / 会议桌：桌首 1 号位 → 两侧右手位、左手位交替 → 桌尾
  const hasEnds = n >= 4;
  const sideN = hasEnds ? n - 2 : n;
  const topN = Math.ceil(sideN / 2);
  const botN = sideN - topN;
  const spacing = (w - 92) / Math.max(1, Math.max(topN, botN) - 1);
  const topXs = centeredRow(topN, spacing);
  const botXs = centeredRow(botN, spacing);
  if (hasEnds) push(-w / 2 - SEAT_OFFSET - 2, 0);
  for (let i = 0; i < Math.max(topN, botN); i++) {
    if (i < botN) push(botXs[i], h / 2 + SEAT_OFFSET);
    if (i < topN) push(topXs[i], -h / 2 - SEAT_OFFSET);
  }
  if (hasEnds) push(w / 2 + SEAT_OFFSET + 2, 0);
  return seats;
}

export function createTable(
  shape: TableShape, x: number, y: number, name: string, seats: number, w?: number, h?: number,
): TableItem {
  const size = w && h ? { w, h } : autoTableSize(shape, seats);
  return {
    id: uid(), name, shape, x, y, w: size.w, h: size.h,
    rotation: 0, seats: makeSeats(shape, size.w, size.h, seats),
    locked: false, zone: '',
  };
}

/**
 * 单桌位次分配（不看门口）：
 * 以指定座位为主位（1号位），沿座位顺序依次编号。
 * 圆桌顺时针、长桌两侧交替、主席台由中间向两侧 —— 均与真实礼仪一致。
 */
export function assignRoles(table: TableItem, hostSeatId?: string): TableItem {
  if (!table.seats.length) return table;
  let hostIdx = hostSeatId ? table.seats.findIndex((s) => s.id === hostSeatId) : -1;
  if (hostIdx < 0) hostIdx = table.seats.findIndex((s) => s.role === 'host');
  if (hostIdx < 0) hostIdx = 0;

  const n = table.seats.length;
  const seats = table.seats.map((s) => ({ ...s, role: 'guest' as Seat['role'], etiquette: '' }));

  // 位次顺序：圆桌必须「左右交替向外」——主位 → 右手 → 左手 → 右手第二 → 左手第二 …
  // 若直接按顺时针编号，2~5 号位会全堆在桌子一侧，与真实中式礼仪不符。
  // 长桌/主席台/剧院式的座位数组本身已按（桌首→两侧交替 / 中间→两侧交替 / 前排从左到右）生成，顺序即位次。
  let order: number[];
  if (table.shape === 'round') {
    order = [hostIdx];
    for (let k = 1; k < n; k++) {
      const step = Math.ceil(k / 2);
      const idx = k % 2 === 1
        ? (hostIdx + step) % n              // 右手边：顺时针下一位
        : ((hostIdx - step) % n + n) % n;   // 左手边：逆时针下一位
      order.push(idx);
    }
  } else {
    order = Array.from({ length: n }, (_, k) => (hostIdx + k) % n);
  }

  order.forEach((idx, k) => {
    seats[idx].etiquette = seatLabel(k + 1);
    if (k === 0) seats[idx].role = 'host';
  });
  return { ...table, seats };
}

/** 座位世界坐标（含桌子旋转） */
export function seatWorldPosition(table: TableItem, seat: Seat) {
  const rad = (table.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: table.x + seat.ax * cos - seat.ay * sin,
    y: table.y + seat.ax * sin + seat.ay * cos,
  };
}

/** 每桌名牌可用间距（横向/弧向），决定名牌最大宽度 */
export function tableSeatSlot(table: TableItem): number {
  const n = table.seats.length;
  if (!n) return SEAT_ARC;
  if (table.shape === 'round') {
    const badgeR = Math.max(table.w / 2 + SEAT_OFFSET, (n * SEAT_ARC) / (Math.PI * 2));
    return (2 * Math.PI * badgeR) / n;
  }
  if (table.shape === 'stage') {
    const perRow = Math.ceil(n / stageRowCount(n, table.h));
    return Math.max(66, (table.w - 156) / Math.max(1, perRow - 1));
  }
  if (table.shape === 'theater') {
    const maxRows = Math.max(1, Math.floor((table.h - 64) / SEAT_ROW_H));
    const perRow = Math.max(1, Math.ceil(n / maxRows));
    return Math.max(58, (table.w - 68) / Math.max(1, perRow - 1));
  }
  const sideN = n >= 4 ? n - 2 : n;
  const perSide = Math.ceil(sideN / 2);
  return Math.max(66, (table.w - 92) / Math.max(1, perSide - 1));
}

/**
 * 名牌缩放系数：与桌子尺寸/座位间距同步。
 * 桌子拉大 → 名牌等比放大；桌子缩小 → 名牌同步缩小，且永远不超过座位间距，保证不遮挡。
 */
export function tableBadgeScale(table: TableItem): number {
  const slot = tableSeatSlot(table);
  return Math.max(0.55, Math.min(1.5, slot / SEAT_ARC));
}

/** 批量生成桌子，自动网格排布（按自适应尺寸计算间距，避免重叠） */
export function generateTables(
  shape: TableShape, count: number, startX: number, startY: number, seatsPerTable: number, perRow = 4,
): TableItem[] {
  const tables: TableItem[] = [];
  const size = autoTableSize(shape, seatsPerTable);
  const gapX = shape === 'round' ? SEAT_OFFSET * 2 + 110 : 130;
  const gapY = shape === 'round' ? SEAT_OFFSET * 2 + 110 : 120;
  const cellW = size.w + gapX;
  const cellH = size.h + gapY;
  for (let i = 0; i < count; i++) {
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    tables.push(createTable(shape, startX + col * cellW, startY + row * cellH, `第 ${i + 1} 桌`, seatsPerTable));
  }
  return tables;
}

/** 桌子排开：把互相压住的桌子往右/往下挪，保证名牌不叠在一起 */
export function resolveOverlaps(tables: TableItem[], canvas: { w: number; h: number }): void {
  const margin = SEAT_OFFSET + 44;
  const placed: TableItem[] = [];
  const sorted = [...tables].sort((a, b) => a.y - b.y || a.x - b.x);
  sorted.forEach((t) => {
    let halfW = t.w / 2 + margin;
    let halfH = t.h / 2 + margin;
    const hit = (o: TableItem) =>
      Math.abs(o.x - t.x) < o.w / 2 + margin + halfW && Math.abs(o.y - t.y) < o.h / 2 + margin + halfH;
    let guard = 0;
    let blocker = placed.find(hit);
    while (blocker && guard++ < 80) {
      const needX = blocker.x + blocker.w / 2 + margin + halfW + 24;
      if (needX + halfW <= canvas.w - 40) {
        t.x = Math.round(needX);
      } else {
        // 换行：放到已摆放内容的下方
        const bottom = placed.reduce((m, o) => Math.max(m, o.y + o.h / 2 + margin), 0);
        t.x = Math.round(60 + halfW);
        t.y = Math.round(bottom + halfH + 24);
        halfW = t.w / 2 + margin;
        halfH = t.h / 2 + margin;
      }
      blocker = placed.find(hit);
    }
    placed.push(t);
  });
  const maxRight = placed.reduce((m, o) => Math.max(m, o.x + o.w / 2 + margin + 40), 0);
  const maxBottom = placed.reduce((m, o) => Math.max(m, o.y + o.h / 2 + margin + 40), 0);
  if (maxRight > canvas.w) canvas.w = Math.round(maxRight);
  if (maxBottom > canvas.h) canvas.h = Math.round(maxBottom);
}

export interface SceneTemplate {
  tables: TableItem[];
  zones: Zone[];
  decors: Decor[];
  doors: Door[];
  canvas: { w: number; h: number };
}

const zone = (label: string, color: string, x: number, y: number, w: number, h: number): Zone =>
  ({ id: uid(), x, y, w, h, label, color, rotation: 0 });

const decor = (kind: Decor['kind'], x: number, y: number, w: number, h: number, label?: string): Decor =>
  ({ id: uid(), kind, x, y, w, h, rotation: 0, label });

/** 各场景的开局模板：不同场景不同布局，避免「换成大会堂还是一片圆桌」 */
export function buildSceneTemplate(scene: SceneType): SceneTemplate {
  if (scene === 'auditorium') {
    const stage = assignRoles(createTable('stage', 900, 232, '舞台 · 主席台', 9, 880, 250));
    const blocks: [number, number, string][] = [
      [540, 720, '观众 1 区'], [1260, 720, '观众 2 区'],
      [540, 1080, '观众 3 区'], [1260, 1080, '观众 4 区'],
    ];
    const tables = [stage, ...blocks.map(([x, y, name]) =>
      assignRoles(createTable('theater', x, y, name, 24, 680, 320)))];
    return {
      tables,
      zones: [
        zone('舞台区', '#b8892f', 380, 70, 1040, 320),
        zone('观众区', '#4b7aa8', 160, 520, 1480, 800),
        zone('媒体区', '#6b7280', 30, 560, 110, 700),
        zone('签到区', '#5b8261', 1660, 560, 120, 700),
      ],
      decors: [
        decor('screen', 900, 120, 660, 52, '主背景屏'),
        decor('podium', 410, 300, 70, 60, '讲台'),
        decor('buffet', 1720, 900, 80, 180, '签到台'),
        decor('plant', 60, 1330, 52, 52),
        decor('plant', 1740, 1330, 52, 52),
      ],
      doors: [{ id: uid(), x: 900, y: 1352, side: 'bottom', kind: 'double', label: '正门' }],
      canvas: { w: 1800, h: 1380 },
    };
  }

  if (scene === 'meeting') {
    const table = assignRoles(createTable('rect', 750, 486, '会议桌', 16));
    return {
      tables: [table],
      zones: [zone('会议区', '#4b7aa8', 250, 330, 1000, 330)],
      decors: [
        decor('screen', 750, 300, 520, 54, '视频会议屏'),
        decor('podium', 244, 486, 80, 64, '发言台'),
        decor('sign', 1210, 720, 64, 84, '指示牌'),
      ],
      doors: [{ id: uid(), x: 750, y: 962, side: 'bottom', kind: 'double', label: '入口' }],
      canvas: { w: 1500, h: 1000 },
    };
  }

  if (scene === 'long') {
    const main = assignRoles(createTable('rect', 900, 460, '长桌 · 主桌', 24));
    const second = assignRoles(createTable('rect', 900, 800, '长桌 · 次桌', 12));
    return {
      tables: [main, second],
      zones: [zone('长桌区', '#b8892f', 250, 340, 1300, 580)],
      decors: [
        decor('cake', 1580, 460, 64, 92, '香槟塔'),
        decor('buffet', 200, 700, 104, 220, '餐台'),
        decor('plant', 1580, 800, 54, 54),
      ],
      doors: [{ id: uid(), x: 900, y: 1102, side: 'bottom', kind: 'double', label: '入口' }],
      canvas: { w: 1800, h: 1150 },
    };
  }

  // 圆桌宴会
  const tables = generateTables('round', 6, 420, 300, 10, 3).map((t) => assignRoles(t));
  return {
    tables,
    zones: [zone('主桌区', '#c1604a', 240, 120, 360, 360)],
    decors: [
      decor('cake', 1180, 980, 58, 82, '香槟塔'),
      decor('buffet', 1560, 950, 100, 200, '餐台'),
    ],
    doors: [{ id: uid(), x: 900, y: 1102, side: 'bottom', kind: 'double', label: '入口' }],
    canvas: { w: 1800, h: 1150 },
  };
}
