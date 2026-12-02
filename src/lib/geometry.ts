import type { Door, SceneType, Seat, TableItem, TableShape } from '../types';
import { uid } from '../types';

const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
/** 数字转中文（1-99），用于宾客位次标签 */
function cnNumber(n: number): string {
  if (n < 10) return CN_NUM[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return (tens === 1 ? '十' : CN_NUM[tens] + '十') + (ones ? CN_NUM[ones] : '');
}
/** 第 guestIndex 位宾客的礼仪标签：1=主宾, 2=副主宾, 3+=三宾/四宾… */
function guestLabel(i: number): string {
  if (i === 1) return '主宾';
  if (i === 2) return '副主宾';
  return `${cnNumber(i)}宾`;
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

/** 门口相对桌心的方向角（弧度，屏幕坐标 y 向下） */
function directionFromDoor(table: TableItem, doors: Door[]): number {
  if (!doors.length) return -Math.PI / 2; // 默认上方为主位
  const door = [...doors].sort(
    (a, b) => Math.hypot(a.x - table.x, a.y - table.y) - Math.hypot(b.x - table.x, b.y - table.y),
  )[0];
  // 主位在门口的对面：从桌心指向"远离门口"的方向
  return Math.atan2(table.y - door.y, table.x - door.x);
}

function angleDiff(a: number, b: number) {
  return Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
}

/**
 * 按中式接待礼仪为单桌分配席位：
 * 主位正对门口；以主位为起点顺时针（屏幕坐标），右侧为尊依次
 * 主宾、副主宾、三宾…；主位正对面为主陪。
 * 每个座位都会得到 etiquette 标签，与桌人数无关。
 */
export function assignRoles(table: TableItem, doors: Door[]): TableItem {
  if (!table.seats.length) return table;
  const seats = table.seats.map((s) => ({ ...s, etiquette: '' }));
  const hostAngleValue = directionFromDoor(table, doors);

  // 按与目标角度的接近程度排序，确定主位
  const byAngle = [...seats].sort(
    (a, b) => angleDiff(Math.atan2(a.ay, a.ax), hostAngleValue) - angleDiff(Math.atan2(b.ay, b.ax), hostAngleValue),
  );
  const host = byAngle[0];
  const hostA = Math.atan2(host.ay, host.ax);
  const assigned = new Set<string>([host.id]);
  host.role = 'host';
  host.etiquette = '主位';

  // 顺时针方向的宾客序列：以主位角度为起点，角度差从小到大（右侧为尊）
  const guests = [...seats]
    .filter((s) => s.id !== host.id)
    .sort((a, b) => {
      const da = (Math.atan2(a.ay, a.ax) - hostA + Math.PI * 2) % (Math.PI * 2);
      const db = (Math.atan2(b.ay, b.ax) - hostA + Math.PI * 2) % (Math.PI * 2);
      return da - db;
    });

  // 宾客序列从"主宾"开始，一直排到末位（支持任意人数桌）
  let guestIndex = 1;
  for (const seat of guests) {
    seat.etiquette = guestLabel(guestIndex);
    seat.role = guestIndex === 1 ? 'chief' : guestIndex === 2 ? 'deputy' : 'guest';
    assigned.add(seat.id);
    guestIndex++;
  }

  // 主陪：主位正对面（若无空位则取最后一位宾客）
  const opposite = [...seats].sort(
    (a, b) => angleDiff(Math.atan2(a.ay, a.ax), hostA + Math.PI) - angleDiff(Math.atan2(b.ay, b.ax), hostA + Math.PI),
  ).find((s) => s.id !== host.id && s.etiquette !== '主宾');
  if (opposite) {
    opposite.role = 'companion';
    opposite.etiquette = '主陪';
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
