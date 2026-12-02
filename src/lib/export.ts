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

export async function captureCanvas(node: HTMLElement, name: string) {
  // 截图前临时重置缩放/平移，保证导出的是完整画布而非可视区局部
  const prevTransform = node.style.transform;
  const prevWidth = node.style.width;
  const prevHeight = node.style.height;
  const w = node.scrollWidth || node.offsetWidth;
  const h = node.scrollHeight || node.offsetHeight;
  node.style.transform = 'none';

  try {
    const canvas = await html2canvas(node, {
      backgroundColor: null,
      scale: 2,
      useCORS: true,
      logging: false,
      width: w,
      height: h,
      windowWidth: w,
      windowHeight: h,
      onclone: (doc) => {
        // 截图不显示位次标签（1号位/2号位…），只保留姓名与桌子
        doc.querySelectorAll('[data-seat-label]').forEach((el) => {
          (el as HTMLElement).style.display = 'none';
        });
        // 隐藏编辑态控件（缩放条、拖拽提示、选中手柄）
        doc.querySelectorAll('[data-edit-only]').forEach((el) => {
          (el as HTMLElement).style.display = 'none';
        });
        // html2canvas 对 boxShadow 渲染有缺陷（会画成灰块），克隆时统一去掉，改用边框保证层次
        doc.querySelectorAll('[data-capture] *').forEach((el) => {
          const s = (el as HTMLElement).style;
          if (s.boxShadow) s.boxShadow = 'none';
          if (s.filter && s.filter.includes('drop-shadow')) s.filter = 'none';
        });
      },
    });
    await new Promise<void>((resolve) => {
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, `${name}-座位表.png`);
        resolve();
      }, 'image/png');
    });
  } finally {
    node.style.transform = prevTransform;
    node.style.width = prevWidth;
    node.style.height = prevHeight;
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
