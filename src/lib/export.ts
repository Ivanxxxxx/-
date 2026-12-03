import html2canvas from 'html2canvas';
import * as XLSX from 'xlsx';
import type { Person, Plan, ProjectData } from '../types';
import { parseRosterText, readDocxText, toPeople } from './rosterImport';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 导出座位表图片。
 * 直接把画布节点克隆到页面顶层再截图：原节点处在 overflow:hidden 的容器里且带缩放，
 * html2canvas 会按可视区裁切；克隆出去后能得到完整、1:1 的整幅画布。
 */
export async function captureCanvas(node: HTMLElement, name: string) {
  const w = Math.round(node.offsetWidth || node.scrollWidth);
  const h = Math.round(node.offsetHeight || node.scrollHeight);

  const stage = document.createElement('div');
  stage.setAttribute('data-export-stage', '');
  stage.style.cssText = [
    'position:fixed', 'left:0', 'top:0', 'z-index:-1', 'opacity:1',
    'width:' + w + 'px', 'height:' + h + 'px', 'overflow:visible',
    'pointer-events:none', 'background:transparent',
  ].join(';');

  const clone = node.cloneNode(true) as HTMLElement;
  clone.style.transform = 'none';
  clone.style.left = '0px';
  clone.style.top = '0px';
  clone.style.width = w + 'px';
  clone.style.height = h + 'px';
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

  try {
    const base = {
      backgroundColor: null as null,
      scale: 2,
      useCORS: true,
      logging: false,
      width: w,
      height: h,
      windowWidth: Math.max(w, window.innerWidth),
      windowHeight: Math.max(h, window.innerHeight),
    };
    // 优先用浏览器自带的 foreignObject 渲染（排版最忠实），失败时回退到 html2canvas 的 canvas 渲染
    let canvas = await html2canvas(clone, { ...base, foreignObjectRendering: true });
    if (isBlank(canvas)) {
      canvas = await html2canvas(clone, base);
    }
    await new Promise<void>((resolve) => {
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, name + '-座位表.png');
        resolve();
      }, 'image/png');
    });
  } finally {
    stage.remove();
  }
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

export function exportPlanSheet(plan: Plan, people: Person[]) {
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

export function downloadRosterTemplate() {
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
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        const people = raw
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
        resolve(people);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsArrayBuffer(file);
  });
}
