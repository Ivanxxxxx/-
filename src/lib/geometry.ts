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

/** 桌型默认尺寸 */
export function shapeSize(shape: TableShape): { w: number; h: number } {
  return shape === 'round' ? { w: 150, h: 150 } : shape === 'theater' ? { w: 320, h: 200 } : { w: 260, h: 110 };
}

/** 生成座位布局（相对桌子中心的本地坐标） */
export function makeSeats(shape: TableShape, w: number, h: number, count: number): Seat[] {
  const seats: Seat[] = [];
  if (shape === 'round') {
    const rx = w / 2 + 30;
    const ry = h / 2 + 30;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      seats.push({
        id: uid(), index: i,
        ax: Math.cos(angle) * rx, ay: Math.sin(angle) * ry,
        role: 'guest', etiquette: '', personId: null,
      });
    }
  } else if (shape === 'theater') {
    const rows = Math.max(1, Math.ceil(count / 12));
    const perRow = Math.ceil(count / rows);
    let n = 0;
    for (let r = 0; r < rows && n < count; r++) {
      const y = -h / 2 + 28 + (r * (h - 56)) / Math.max(1, rows - 1);
      for (let c = 0; c < perRow && n < count; c++) {
        const x = -w / 2 + 30 + (c * (w - 60)) / Math.max(1, perRow - 1);
        seats.push({ id: uid(), index: n++, ax: x, ay: y, role: 'guest', etiquette: '', personId: null });
      }
    }
  } else {
    // 长桌 / 会议桌：两侧对坐
    const sideCount = Math.ceil(count / 2);
    let n = 0;
    for (let i = 0; i < sideCount && n < count; i++) {
      const y = -h / 2 + 26 + (i * (h - 52)) / Math.max(1, sideCount - 1);
      seats.push({ id: uid(), index: n++, ax: -w / 2 - 24, ay: y, role: 'guest', etiquette: '', personId: null });
      if (n < count) seats.push({ id: uid(), index: n++, ax: w / 2 + 24, ay: y, role: 'guest', etiquette: '', personId: null });
    }
  }
  return seats;
}

export function createTable(
  scene: TableShape, x: number, y: number, name: string, seats: number, w?: number, h?: number,
): TableItem {
  const size =
    scene === 'round' ? { w: w ?? 150, h: h ?? 150 }
      : scene === 'theater' ? { w: w ?? 320, h: h ?? 200 }
        : { w: w ?? 260, h: h ?? 110 };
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

/** 批量生成桌子，自动网格排布 */
export function generateTables(
  shape: TableShape, count: number, startX: number, startY: number, seatsPerTable: number,
): TableItem[] {
  const tables: TableItem[] = [];
  const gap = shape === 'round' ? 150 : shape === 'theater' ? 120 : 110;
  const sample = createTable(shape, 0, 0, '', seatsPerTable);
  const cellW = sample.w + gap;
  const cellH = sample.h + gap;
  for (let i = 0; i < count; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    tables.push(createTable(shape, startX + col * cellW, startY + row * cellH, `第 ${i + 1} 桌`, seatsPerTable));
  }
  return tables;
}
