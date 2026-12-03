import type { Plan } from '../types';

export interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

/**
 * 内容包围盒：桌子（含名牌外圈）、分区、素材、门口、平面图的并集。
 * 导出与「适应画面」共用同一套算法，保证「看得到什么就导出什么」。
 */
export function planBounds(
  plan: Plan,
  canvas: { w: number; h: number },
  opts: { includeCanvas?: boolean; pad?: number } = {},
): Bounds {
  const includeCanvas = opts.includeCanvas ?? true;
  const pad = opts.pad ?? 40;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const push = (x1: number, y1: number, x2: number, y2: number) => {
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return;
    minX = Math.min(minX, x1);
    minY = Math.min(minY, y1);
    maxX = Math.max(maxX, x2);
    maxY = Math.max(maxY, y2);
  };

  if (includeCanvas) push(0, 0, canvas.w, canvas.h);

  // 桌子：名牌环绕在桌外，按半宽/半高外扩，长桌也不会被切
  plan.tables.forEach((t) => {
    const out = 96;
    push(t.x - t.w / 2 - out, t.y - t.h / 2 - out, t.x + t.w / 2 + out, t.y + t.h / 2 + out);
  });

  (plan.zones ?? []).forEach((z) => push(z.x, z.y - 30, z.x + z.w, z.y + z.h + 6));
  (plan.decors ?? []).forEach((d) => push(d.x - d.w / 2 - 24, d.y - d.h / 2 - 24, d.x + d.w / 2 + 24, d.y + d.h / 2 + 40));
  (plan.doors ?? []).forEach((d) => {
    const halfW = Math.max(48, (d.width ?? 92) / 2 + 30);
    push(d.x - halfW, d.y - 56, d.x + halfW, d.y + 84);
  });
  if (plan.floorPlan) {
    const f = plan.floorPlan;
    push(f.x, f.y, f.x + f.w, f.y + f.h);
  }

  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: canvas.w, maxY: canvas.h };
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

export function boundsSize(b: Bounds) {
  return { w: Math.max(1, Math.round(b.maxX - b.minX)), h: Math.max(1, Math.round(b.maxY - b.minY)) };
}
