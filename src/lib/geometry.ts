import type { Door, Seat, TableItem, TableShape } from '../types';
import { uid } from '../types';

/** 生成座位布局（相对桌子中心的本地坐标） */
export function makeSeats(shape: TableShape, w: number, h: number, count: number): Seat[] {
  const seats: Seat[] = [];
  if (shape === 'round') {
    const rx = w / 2 + 30;
    const ry = h / 2 + 30;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      seats.push({
        id: uid(),
        index: i,
        ax: Math.cos(angle) * rx,
        ay: Math.sin(angle) * ry,
        role: 'guest',
        personId: null,
      });
    }
  } else if (shape === 'theater') {
    // 大会堂：面向舞台，多排排布
    const rows = Math.max(1, Math.ceil(count / 12));
    const perRow = Math.ceil(count / rows);
    let n = 0;
    for (let r = 0; r < rows && n < count; r++) {
      const y = -h / 2 + 28 + (r * (h - 56)) / Math.max(1, rows - 1);
      for (let c = 0; c < perRow && n < count; c++) {
        const x = -w / 2 + 30 + (c * (w - 60)) / Math.max(1, perRow - 1);
        seats.push({ id: uid(), index: n++, ax: x, ay: y, role: 'guest', personId: null });
      }
    }
  } else {
    // 长桌 / 会议桌：两侧对坐，顶端留给主位
    const sideCount = Math.ceil(count / 2);
    let n = 0;
    for (let i = 0; i < sideCount && n < count; i++) {
      const y = -h / 2 + 26 + (i * (h - 52)) / Math.max(1, sideCount - 1);
      seats.push({ id: uid(), index: n++, ax: -w / 2 - 24, ay: y, role: 'guest', personId: null });
      if (n < count) {
        seats.push({ id: uid(), index: n++, ax: w / 2 + 24, ay: y, role: 'guest', personId: null });
      }
    }
  }
  return seats;
}

export function createTable(
  scene: TableShape,
  x: number,
  y: number,
  name: string,
  seats: number,
  w?: number,
  h?: number,
): TableItem {
  const size =
    scene === 'round'
      ? { w: w ?? 150, h: h ?? 150 }
      : scene === 'theater'
        ? { w: w ?? 320, h: h ?? 200 }
        : { w: w ?? 260, h: h ?? 110 };
  return {
    id: uid(),
    name,
    shape: scene,
    x,
    y,
    w: size.w,
    h: size.h,
    rotation: 0,
    seats: makeSeats(scene, size.w, size.h, seats),
    locked: false,
    zone: '',
  };
}

/** 根据门口方向，决定主位应处的角度（相对桌子中心） */
function hostAngle(dx: number, dy: number): number {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? Math.PI : 0;
  return dy > 0 ? -Math.PI / 2 : Math.PI / 2;
}

/**
 * 按中式宴会惯例为单桌分配角色：
 * 主位正对门口，主宾在主位右手侧，副主宾在左手侧，主陪在主位对面。
 */
export function assignRoles(table: TableItem, doors: Door[]): TableItem {
  if (!table.seats.length) return table;
  const seats = table.seats.map((s) => ({ ...s }));

  let hostAngleValue = -Math.PI / 2; // 默认上方为主位
  if (doors.length) {
    // 取距离最近的门口
    const door = [...doors].sort(
      (a, b) => Math.hypot(a.x - table.x, a.y - table.y) - Math.hypot(b.x - table.x, b.y - table.y),
    )[0];
    hostAngleValue = hostAngle(table.x - door.x, table.y - door.y);
  }

  // 找与理想角度最接近的座位
  const angularDistance = (a: number, b: number) => {
    const d = Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    return d;
  };
  const sorted = [...seats].sort(
    (a, b) =>
      angularDistance(Math.atan2(a.ay, a.ax), hostAngleValue) -
      angularDistance(Math.atan2(b.ay, b.ax), hostAngleValue),
  );
  const host = sorted[0];
  host.role = 'host';
  const mainGuest = sorted[1];
  if (mainGuest) mainGuest.role = 'chief';
  const deputy = sorted[sorted.length - 1];
  if (deputy && deputy.id !== host.id) deputy.role = 'deputy';
  const companion = sorted.find((s) => Math.abs(angularDistance(Math.atan2(s.ay, s.ax), hostAngleValue + Math.PI)) < 0.6 && s.id !== host.id);
  if (companion && companion.id !== mainGuest?.id) companion.role = 'companion';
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
  shape: TableShape,
  count: number,
  startX: number,
  startY: number,
  seatsPerTable: number,
): TableItem[] {
  const tables: TableItem[] = [];
  // 间距需容纳桌体 + 四周名牌，避免相邻桌名牌重叠
  const gap = shape === 'round' ? 150 : shape === 'theater' ? 120 : 110;
  const sample = createTable(shape, 0, 0, '', seatsPerTable);
  const cellW = sample.w + gap;
  const cellH = sample.h + gap;
  for (let i = 0; i < count; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    tables.push(
      createTable(
        shape,
        startX + col * cellW,
        startY + row * cellH,
        `第 ${i + 1} 桌`,
        seatsPerTable,
      ),
    );
  }
  return tables;
}
