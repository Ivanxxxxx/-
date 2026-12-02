import type { SceneType, Seat, TableItem, TableShape } from '../types';
import { seatLabel, uid } from '../types';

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

/** 场景 → 桌型：圆桌=round，长桌/会议=rect，大会堂=theater */
export function sceneToShape(scene: SceneType): TableShape {
  return scene === 'auditorium' ? 'theater' : scene === 'round' ? 'round' : 'rect';
}

/** 桌型默认尺寸（不含人数自适应） */
export function shapeSize(shape: TableShape): { w: number; h: number } {
  return shape === 'round' ? { w: 150, h: 150 } : shape === 'theater' ? { w: 320, h: 200 } : { w: 260, h: 110 };
}

/**
 * 名牌占用的弧长（px）。
 * 名牌最宽 92，间距取 96 保证相邻名牌永不重叠；
 * 导出截图按 DOM 实际尺寸 ×2 渲染，与屏幕缩放无关，因此桌径做大后导出依然清晰。
 */
const SEAT_ARC = 96;
/** 名牌相对桌边外扩距离 */
export const SEAT_OFFSET = 30;

/**
 * 按人数计算合适桌径：
 * - 圆桌：圆周需容纳 n 个名牌 → 桌径 ≈ (n × SEAT_ARC) / π，再加上名牌外扩占用
 * - 长桌/会议桌：两侧对坐，每侧 ceil(n/2) 人，桌长按每侧人数 × 座位宽
 * - 大会堂：按每行最多 12 人排布，行数决定高度
 * 结果保证不小于主题默认尺寸，也不超过画布可用上限。
 */
export function autoTableSize(shape: TableShape, count: number): { w: number; h: number } {
  const n = Math.max(1, count);
  if (shape === 'round') {
    // 周长容纳所有名牌，名牌中心圆半径 = 桌半径 + SEAT_OFFSET
    const badgeRadius = (n * SEAT_ARC) / (Math.PI * 2);
    const tableRadius = badgeRadius - SEAT_OFFSET;
    const d = Math.max(150, Math.round(tableRadius * 2));
    return { w: d, h: d };
  }
  if (shape === 'theater') {
    const perRow = Math.min(12, n);
    const rows = Math.ceil(n / 12);
    // 每行座位间距 + 两侧边距
    const w = Math.max(320, perRow * SEAT_ARC + 40);
    const h = Math.max(200, rows * 78 + 40);
    return { w, h };
  }
  // 长桌 / 会议桌：上下两侧对坐，每侧 ceil(n/2)
  const perSide = Math.ceil(n / 2);
  const w = Math.max(260, perSide * SEAT_ARC + 40);
  const h = Math.max(110, 120);
  return { w, h };
}

/** 生成座位布局（相对桌子中心的本地坐标） */
export function makeSeats(shape: TableShape, w: number, h: number, count: number): Seat[] {
  const seats: Seat[] = [];
  if (shape === 'round') {
    // 名牌中心圆半径随桌径外扩，保证每人间距 ≥ SEAT_ARC
    const badgeR = Math.max(w / 2 + SEAT_OFFSET, (count * SEAT_ARC) / (Math.PI * 2));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      seats.push({
        id: uid(), index: i,
        ax: Math.cos(angle) * badgeR, ay: Math.sin(angle) * badgeR,
        role: 'guest', etiquette: '', personId: null,
      });
    }
  } else if (shape === 'theater') {
    const rows = Math.max(1, Math.ceil(count / 12));
    const perRow = Math.ceil(count / rows);
    let n = 0;
    for (let r = 0; r < rows && n < count; r++) {
      const y = -h / 2 + 34 + (r * (h - 68)) / Math.max(1, rows - 1);
      for (let c = 0; c < perRow && n < count; c++) {
        // 每行居中排布，间距按可用宽度均分（不足时退化为最小间距，靠桌变宽解决）
        const x = perRow === 1 ? 0 : -w / 2 + 34 + (c * (w - 68)) / (perRow - 1);
        seats.push({ id: uid(), index: n++, ax: x, ay: y, role: 'guest', etiquette: '', personId: null });
      }
    }
  } else {
    // 长桌 / 会议桌：上下两侧对坐（座位沿桌长方向排开，名牌放桌外）
    const perSide = Math.ceil(count / 2);
    let n = 0;
    for (let i = 0; i < perSide && n < count; i++) {
      const x = perSide === 1 ? 0 : -w / 2 + 34 + (i * (w - 68)) / (perSide - 1);
      // 上侧
      seats.push({ id: uid(), index: n++, ax: x, ay: -h / 2 - 28, role: 'guest', etiquette: '', personId: null });
      if (n < count) seats.push({ id: uid(), index: n++, ax: x, ay: h / 2 + 28, role: 'guest', etiquette: '', personId: null });
    }
  }
  return seats;
}

export function createTable(
  scene: TableShape, x: number, y: number, name: string, seats: number, w?: number, h?: number,
): TableItem {
  const size = w && h ? { w, h } : autoTableSize(scene, seats);
  return {
    id: uid(), name, shape: scene, x, y, w: size.w, h: size.h,
    rotation: 0, seats: makeSeats(scene, size.w, size.h, seats),
    locked: false, zone: '',
  };
}

/**
 * 按用户指定的主位为单桌分配位次（不看门口）：
 * 主位 = 1号位；以主位为起点，右手（屏幕顺时针）依次 2、4、6…，
 * 左手（屏幕逆时针）依次 3、5、7…，左右交替编号。
 * @param table 桌子
 * @param hostSeatId 指定为主位的座位 id；不传则沿用现有主位或取第一个座位
 */
export function assignRoles(table: TableItem, hostSeatId?: string): TableItem {
  if (!table.seats.length) return table;
  const seats = table.seats.map((s) => ({ ...s, etiquette: '', role: 'guest' as Seat['role'] }));

  // 确定主位座位
  let host = hostSeatId ? seats.find((s) => s.id === hostSeatId) : undefined;
  if (!host) host = seats.find((s) => s.role === 'host');
  if (!host) host = seats[0];
  const hostA = Math.atan2(host.ay, host.ax);
  host.role = 'host';
  host.etiquette = seatLabel(1);

  // 其余座位按与主位的顺时针角距排序
  const others = seats.filter((s) => s.id !== host!.id);
  const cwDist = (s: Seat) => (Math.atan2(s.ay, s.ax) - hostA + Math.PI * 4) % (Math.PI * 2);
  const clockwise = [...others].sort((a, b) => cwDist(a) - cwDist(b)); // 右手侧：2,4,6…
  const counter = [...others].sort((a, b) => cwDist(b) - cwDist(a));  // 左手侧：3,5,7…

  const assigned = new Set<string>([host.id]);
  let number = 2;
  let ci = 0;
  let di = 0;
  while (assigned.size < seats.length) {
    // 右手一个
    while (ci < clockwise.length && assigned.has(clockwise[ci].id)) ci++;
    if (ci < clockwise.length) {
      clockwise[ci].etiquette = seatLabel(number++);
      assigned.add(clockwise[ci].id);
      ci++;
    }
    if (assigned.size >= seats.length) break;
    // 左手一个
    while (di < counter.length && assigned.has(counter[di].id)) di++;
    if (di < counter.length) {
      counter[di].etiquette = seatLabel(number++);
      assigned.add(counter[di].id);
      di++;
    }
    if (ci >= clockwise.length && di >= counter.length) break;
  }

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

/** 批量生成桌子，自动网格排布（按自适应尺寸计算间距，避免重叠） */
export function generateTables(
  shape: TableShape, count: number, startX: number, startY: number, seatsPerTable: number,
): TableItem[] {
  const tables: TableItem[] = [];
  const size = autoTableSize(shape, seatsPerTable);
  // 名牌外扩占位 + 桌与桌之间的可视间距
  const gapX = shape === 'round' ? SEAT_OFFSET * 2 + 90 : 110;
  const gapY = shape === 'round' ? SEAT_OFFSET * 2 + 90 : 100;
  const cellW = size.w + gapX;
  const cellH = size.h + gapY;
  const perRow = 4;
  for (let i = 0; i < count; i++) {
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    tables.push(createTable(shape, startX + col * cellW, startY + row * cellH, `第 ${i + 1} 桌`, seatsPerTable));
  }
  return tables;
}
