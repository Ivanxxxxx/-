import type { TableShape } from '../types';

export interface DetectedTable {
  x: number;
  y: number;
  w: number;
  h: number;
  shape: TableShape;
  confidence: number;
}

/**
 * 从场地平面图检测桌子轮廓（纯前端，无后端）。
 * 思路：缩放图片 → 灰度 + 边缘检测 → 连通域分析 → 圆形/矩形判定。
 * 返回画布坐标系下的候选桌子；结果仅供初排，需人工校对。
 */
export async function detectTables(
  file: File,
  canvasW: number,
  canvasH: number,
  maxTables = 40,
): Promise<{ detected: DetectedTable[]; dataUrl: string; imgW: number; imgH: number }> {
  const dataUrl = await readAsDataURL(file);
  const img = await loadImage(dataUrl);
  // 缩小以加速处理
  const scale = Math.min(1, 700 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // 灰度 + 二值化：深色的线条/桌子为前景
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    gray[i] = (r * 0.299 + g * 0.587 + b * 0.114) | 0;
  }
  // 自适应阈值（Otsu 简化版：用均值 - 偏移）
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  const mean = sum / gray.length;
  const threshold = Math.max(40, mean - 25);
  const binary = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) binary[i] = gray[i] < threshold ? 1 : 0;

  // 连通域标记（4 邻域，BFS）
  const visited = new Uint8Array(w * h);
  const regions: { cells: number[]; minX: number; maxX: number; minY: number; maxY: number; area: number; fill: number }[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!binary[i] || visited[i]) continue;
    const queue = [i];
    visited[i] = 1;
    const cells: number[] = [];
    let minX = w, maxX = 0, minY = h, maxY = 0;
    while (queue.length) {
      const cur = queue.pop()!;
      cells.push(cur);
      const cx = cur % w, cy = (cur / w) | 0;
      minX = Math.min(minX, cx); maxX = Math.max(maxX, cx);
      minY = Math.min(minY, cy); maxY = Math.max(maxY, cy);
      const neighbors = [cur - 1, cur + 1, cur - w, cur + w];
      for (const n of neighbors) {
        if (n < 0 || n >= w * h || visited[n] || !binary[n]) continue;
        // 防止跨行环绕
        if ((n === cur - 1 && cx === 0) || (n === cur + 1 && cx === w - 1)) continue;
        visited[n] = 1;
        queue.push(n);
      }
    }
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    const fill = cells.length / (bw * bh);
    // 实心桌面（fill 高）或轮廓线（细线环，周长 ∝ 边长）都算候选；
    // 仅排除真正的细长线段（长宽比悬殊且填充率极低）。
    const elongated = (bw / bh > 6 || bh / bw > 6) && fill < 0.25;
    if (cells.length >= 50 && bw >= 12 && bh >= 12 && !elongated) {
      regions.push({ cells, minX, maxX, minY, maxY, area: cells.length, fill });
    }
  }

  regions.sort((a, b) => b.area - a.area);
  const toCanvasX = (x: number) => (x / w) * canvasW;
  const toCanvasY = (y: number) => (y / h) * canvasH;
  const detected: DetectedTable[] = regions.slice(0, maxTables).map((r) => {
    const bw = r.maxX - r.minX + 1, bh = r.maxY - r.minY + 1;
    const ratio = bw / bh;
    const isRound = ratio > 0.75 && ratio < 1.35;
    const shape: TableShape = isRound ? 'round' : 'rect';
    // 会议/长桌：宽高比大
    if (ratio >= 1.35) {
      return {
        x: toCanvasX((r.minX + r.maxX) / 2),
        y: toCanvasY((r.minY + r.maxY) / 2),
        w: Math.max(120, toCanvasX(bw) * 0.8),
        h: Math.max(60, toCanvasY(bh) * 0.8),
        shape: 'rect',
        confidence: Math.min(1, 0.5 + bw / 500),
      };
    }
    const size = Math.max(toCanvasX(bw), toCanvasY(bh)) * 0.8;
    return {
      x: toCanvasX((r.minX + r.maxX) / 2),
      y: toCanvasY((r.minY + r.maxY) / 2),
      w: Math.max(80, size),
      h: Math.max(80, toCanvasY(bh) * 0.8),
      shape,
      confidence: Math.min(1, 0.5 + bw / 500),
    };
  });

  return { detected, dataUrl, imgW: img.width, imgH: img.height };
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = src;
  });
}
