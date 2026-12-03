import type { Person, Plan, ProjectData } from '../types';
import { parseRosterText, readDocxText, toPeople } from './rosterImport';
import { boundsSize, planBounds } from './bounds';
import { useStore } from '../store';

// 重依赖按需加载：html2canvas / xlsx 只在导出/导入时才需要，
// 打进首屏会让国产系统等老机器解析慢、首帧空白，误以为打不开。
async function getHtml2Canvas() {
  const m = await import('html2canvas');
  const mod = ((m as unknown as { default?: unknown }).default ?? m) as unknown;
  return mod as typeof import('html2canvas').default;
}
async function getXLSX() {
  const m = await import('xlsx');
  return ((m as unknown as { default?: typeof m }).default ?? m) as typeof import('xlsx');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 导出座位表。
 * 1. 按「内容包围盒」计算导出区域 —— 桌子拖到画布外也一定入镜，不会截不到；
 * 2. 克隆到页面顶层再截图，避免 overflow:hidden 容器按可视区裁切、缩放导致错位；
 * 3. 3 倍（超清 4 倍）超采样，文字边缘清晰，可直接打印。
 */
export type ExportQuality = 'hd' | 'ultra';

export interface ExportInfo {
  w: number;
  h: number;
  pixelW: number;
  pixelH: number;
  scale: number;
  bytes: number;
}

// 浏览器 canvas 有尺寸/面积上限：单边 12000px、总量 6000 万像素是各内核都比较安全的范围
const MAX_SIDE = 12000;
const MAX_PIXELS = 60_000_000;

function pickScale(w: number, h: number, want: number) {
  const bySide = MAX_SIDE / Math.max(w, h);
  const byArea = Math.sqrt(MAX_PIXELS / (w * h));
  return Math.max(1, Math.min(want, bySide, byArea));
}

/** 把画布内容渲染成一张离屏 canvas（等比包围盒、顶层 stage、无编辑控件） */
async function renderCanvas(node: HTMLElement, wantScale: number) {
  const st = useStore.getState();
  const plan = st.project.plans.find((p) => p.id === st.project.activePlanId);
  const canvas = st.project.canvas;
  const b = plan ? planBounds(plan, canvas, { pad: 48 }) : { minX: 0, minY: 0, maxX: canvas.w, maxY: canvas.h };
  const { w, h } = boundsSize(b);

  const canvasBg = getComputedStyle(node).backgroundColor;
  const cs = getComputedStyle(node);
  const bgImage = cs.backgroundImage;

  const stage = document.createElement('div');
  stage.setAttribute('data-export-stage', '');
  stage.style.cssText = [
    'position:fixed', 'left:0', 'top:0', 'z-index:-1',
    `width:${w}px`, `height:${h}px`, 'overflow:hidden',
    'pointer-events:none', `background-color:${canvasBg}`,
  ].join(';');

  // 网格由 stage 统一绘制（画布外的区域也连续），克隆层只保留内容
  if (bgImage && bgImage !== 'none') {
    stage.style.backgroundImage = bgImage;
    stage.style.backgroundSize = cs.backgroundSize;
    stage.style.backgroundRepeat = cs.backgroundRepeat;
    stage.style.backgroundPosition = `${-b.minX}px ${-b.minY}px`;
  }

  const clone = node.cloneNode(true) as HTMLElement;
  clone.style.position = 'absolute';
  clone.style.transform = 'none';
  clone.style.left = `${-b.minX}px`;
  clone.style.top = `${-b.minY}px`;
  clone.style.width = `${canvas.w}px`;
  clone.style.height = `${canvas.h}px`;
  clone.style.background = 'transparent';
  clone.style.backgroundImage = 'none';
  stage.appendChild(clone);
  document.body.appendChild(stage);

  // 导出态清理：不显示位次标签与编辑控件；去掉阴影（html2canvas 会把 boxShadow 画成灰块）
  clone.querySelectorAll('[data-seat-label],[data-edit-only]').forEach((el) => {
    (el as HTMLElement).style.display = 'none';
  });
  clone.querySelectorAll<HTMLElement>('*').forEach((el) => {
    if (el.style.boxShadow) el.style.boxShadow = 'none';
    if (el.style.filter && el.style.filter.includes('drop-shadow')) el.style.filter = 'none';
    el.style.transition = 'none';
  });

  const scale = pickScale(w, h, wantScale);

  try {
    const base = {
      backgroundColor: canvasBg || '#ffffff',
      scale,
      useCORS: true,
      logging: false,
      width: w,
      height: h,
      windowWidth: Math.max(w, window.innerWidth),
      windowHeight: Math.max(h, window.innerHeight),
    };
    // 优先用浏览器自带的 foreignObject 渲染（排版最忠实），失败时回退到 canvas 渲染
    const html2canvas = await getHtml2Canvas();
    let out = await html2canvas(stage, { ...base, foreignObjectRendering: true });
    if (isBlank(out)) out = await html2canvas(stage, base);
    if (isBlank(out)) out = await html2canvas(stage, { ...base, foreignObjectRendering: false });
    return { out, w, h, scale };
  } finally {
    stage.remove();
  }
}

/** 导出 PNG（默认 3 倍，超清 4 倍；受浏览器上限自动收敛） */
export async function captureCanvas(node: HTMLElement, name: string, quality: ExportQuality = 'hd'): Promise<ExportInfo> {
  const { out, w, h, scale } = await renderCanvas(node, quality === 'ultra' ? 4 : 3);
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('图片生成失败');
  downloadBlob(blob, `${name}-座位表.png`);
  return { w, h, pixelW: out.width, pixelH: out.height, scale, bytes: blob.size };
}

/**
 * 导出 PDF：A3 横版（内容为竖版时自动改竖版），按比例留 8mm 页边距。
 * 图片以 JPEG 直接嵌入，文字仍是 3 倍采样，打印清晰；jsPDF 按需加载。
 */
export async function exportCanvasPdf(node: HTMLElement, name: string): Promise<ExportInfo> {
  const { out, w, h, scale } = await renderCanvas(node, 3);
  const dataUrl = out.toDataURL('image/jpeg', 0.95);
  if (dataUrl.length < 1000) throw new Error('图片生成失败');
  const { jsPDF } = await import('jspdf');

  const PAGE_W = 420; // A3 长边 mm
  const PAGE_H = 297;
  const M = 8;
  const pdf = new jsPDF({
    orientation: w >= h ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a3',
    compress: true,
  });
  const availW = PAGE_W - M * 2;
  const availH = PAGE_H - M * 2;
  const k = Math.min(availW / w, availH / h);
  const drawW = w * k;
  const drawH = h * k;
  pdf.addImage(dataUrl, 'JPEG', (PAGE_W - drawW) / 2, (PAGE_H - drawH) / 2, drawW, drawH, undefined, 'FAST');
  pdf.save(`${name}-座位表.pdf`);
  return { w, h, pixelW: out.width, pixelH: out.height, scale, bytes: dataUrl.length };
}


/** 判断画布是否几乎全透明（foreignObject 在个别浏览器会产出空图） */
function isBlank(canvas: HTMLCanvasElement): boolean {
  try {
    const probe = document.createElement('canvas');
    probe.width = 64;
    probe.height = 64;
    const ctx = probe.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(canvas, 0, 0, 64, 64);
    const data = ctx.getImageData(0, 0, 64, 64).data;
    let opaque = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 8) opaque += 1;
    return opaque < 64;
  } catch {
    return false;
  }
}

export function exportProject(project: ProjectData) {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${project.name || '宴会'}-座位方案.json`);
}

export async function exportPlanSheet(plan: Plan, people: Person[]) {
  const XLSX = await getXLSX();
  const personMap = new Map(people.map((p) => [p.id, p]));
  const rows: (string | number)[][] = [['桌号', '位次', '姓名', '职务', '单位', '备注']];
  plan.tables.forEach((t) => {
    const ordered = [...t.seats].sort((a, b) => {
      const num = (x: typeof a) => (x.role === 'host' ? 1 : Number(x.etiquette.match(/(\d+)/)?.[1] ?? 999));
      return num(a) - num(b) || a.index - b.index;
    });
    ordered.forEach((s) => {
      const p = s.personId ? personMap.get(s.personId) : undefined;
      rows.push([
        t.name,
        s.etiquette || `第 ${s.index + 1} 位`,
        p?.name ?? '',
        p?.title ?? '',
        p?.org ?? '',
        p?.note ?? '',
      ]);
    });
  });
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 18 }, { wch: 20 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '座位表');
  XLSX.writeFile(wb, `${plan.name}-座位清单.xlsx`);
}

export async function downloadRosterTemplate() {
  const XLSX = await getXLSX();
  const rows = [
    ['姓名', '职务', '单位', '职级权重', '标签', '备注', '性别'],
    ['张明远', '董事长', '华辰集团', 100, '主宾', '忌辛辣', '男'],
    ['李婉清', '总经理', '华辰集团', 90, '', '', '女'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 12 }, { wch: 16 }, { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 20 }, { wch: 8 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '人员名单');
  XLSX.writeFile(wb, '宴会名单模板.xlsx');
}

/** 职级权重：优先读取显式权重列，否则按职务关键词推断 */
function inferRank(title: string, explicit: unknown): number {
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    const n = Number(explicit);
    if (!Number.isNaN(n)) return n;
  }
  const rules: [RegExp, number][] = [
    [/董事长|书记|主席|部长|市长|将军/, 100],
    [/总经理|总裁|副市长|局长|院长|校长/, 90],
    [/总监|副市长|处长|主任|经理/, 70],
    [/主管|副经理|科长|工程师/, 50],
    [/专员|助理|主管助理/, 35],
  ];
  for (const [re, score] of rules) if (re.test(title)) return score;
  return 30;
}

export async function parseRoster(file: File): Promise<Omit<Person, 'id'>[]> {
  const lower = file.name.toLowerCase();
  // Word 文档：解压 XML → 按段落/分桌解析 → 转为人员
  if (lower.endsWith('.docx')) {
    const text = await readDocxText(file);
    const roster = parseRosterText(text);
    const people = toPeople(roster);
    return people;
  }
  // .txt / .csv 纯文本名单
  if (lower.endsWith('.txt') || lower.endsWith('.csv')) {
    const text = await file.text();
    const roster = parseRosterText(text);
    return toPeople(roster);
  }
  // Excel 表格
  const XLSX = await getXLSX();
  const data = new Uint8Array(await file.arrayBuffer());
  const wb = XLSX.read(data, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  return raw
    .map((row) => {
      const name = String(row['姓名'] ?? row['name'] ?? '').trim();
      if (!name) return null;
      const title = String(row['职务'] ?? row['title'] ?? '').trim();
      const tags = String(row['标签'] ?? row['tags'] ?? '')
        .split(/[,，、]/)
        .map((t) => t.trim())
        .filter(Boolean);
      const genderRaw = String(row['性别'] ?? '').trim();
      return {
        name,
        title,
        org: String(row['单位'] ?? row['organization'] ?? '').trim(),
        rank: inferRank(title, row['职级权重'] ?? row['rank']),
        tags,
        note: String(row['备注'] ?? row['note'] ?? '').trim(),
        ...(genderRaw === '男' || genderRaw === '女' ? { gender: genderRaw as '男' | '女' } : {}),
      };
    })
    .filter((p): p is Omit<Person, 'id'> => p !== null);
}
