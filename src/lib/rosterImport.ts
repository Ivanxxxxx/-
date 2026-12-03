import type { Person } from '../types';

export interface ParsedPerson {
  name: string;
  title: string;
  org: string;
  rank: number;
  tags: string[];
  /** 该行代表的人数（"招商专员2人" → 2） */
  count: number;
  /** 整行原文，便于核对 */
  raw: string;
}

export interface ParsedTable {
  name: string;
  /** 名单括号里声明的人数 */
  declaredCount: number;
  people: ParsedPerson[];
}

export interface ParsedRoster {
  title: string;
  tables: ParsedTable[];
  warnings: string[];
}

/** 行政 / 企业职级 → 排位权重（数值越大越靠前） */
const LEVEL_RULES: [RegExp, number][] = [
  [/正国|国家级正职/, 200],
  [/副国|国家级副职/, 190],
  [/正部|部长级/, 180],
  // "副部长"是部门副职（副厅/正处级），不是"副部级"，必须排除
  [/副部(?!长)|副部级/, 170],
  [/正厅|正厅级/, 150],
  [/一级巡视员|一巡/, 145],
  [/副厅|副厅级/, 140],
  [/二级巡视员|二巡/, 135],
  [/正处|正处级/, 120],
  [/一级调研员/, 110],
  [/副处|副处级/, 105],
  [/四级调研员|三级调研员/, 78],
  [/正科|正科级/, 90],
  [/副科|副科级/, 80],
];

const TITLE_RULES: [RegExp, number][] = [
  [/董事局主席|董事长|主席|党委书记|书记|纪委书记|主席团/, 130],
  [/总经理|总裁|CEO|创始人|院长|校长|行长/, 120],
  [/副总裁|副总经理|常务副总|副会长|副主席|副部长|副理事长/, 110],
  [/总监|总师|总工程师|秘书长|会长|理事长/, 100],
  [/主任|部长|局长|处长|司长|厅长|市长|专员/, 95],
  [/副总经理|副总|副处长|副局长|副司长|副秘书长/, 88],
  [/经理|总裁助理|董秘|特助/, 75],
  [/研究员|工程师|设计师|总监助理/, 70],
  [/调研员|巡视员|科长|副经理/, 62],
];

function inferRank(text: string): number {
  for (const [re, score] of LEVEL_RULES) if (re.test(text)) return score;
  for (const [re, score] of TITLE_RULES) if (re.test(text)) return score;
  return 50;
}

function inferOrg(title: string): string {
  const m = title.match(
    /^([\u4e00-\u9fa5A-Za-z0-9（）()·]{2,20}?(?:有限公司|集团|公司|研究院|商会|联合会|协会|学会|中心|大学|学院|银行|医院|事务所|商会|工商联|统战部|发改局|科技局|工信部|工业和信息化部|宣传部|纪检委|税务局))/,
  );
  return m ? m[1] : '';
}

function collapseSpaces(s: string): string {
  return s.replace(/\s+/g, '').trim();
}

/** 这些词出现在「姓名」里说明切错了，多半是职务/机构被并进来 */
const NOT_A_NAME = /(领导|负责人|专员|公司|集团|中心|协会|商会|经理|部长|书记|主席|主任|院长|理事|董事长|总经理|总裁)/;

/**
 * 拆出「姓名」与「职务」。
 * 真实名单里两字姓名常用空格撑开、与三字姓名对齐（"陆  军   全国工商联…"），
 * 直接按 `\s{2,}` 切会让姓名只剩一个字，随后整行被当成姓名
 * （"陆  军   全国工商联…" → 名牌显示成"陆军全…"）。
 */
function splitNameTitle(line: string): { name: string; title: string } {
  // 1) 制表符分隔（Word 表格复制出来常见）
  if (line.includes('\t')) {
    const parts = line.split('\t');
    const n = collapseSpaces(parts[0]);
    if (/^[\u4e00-\u9fa5·]{2,4}$/.test(n) && !NOT_A_NAME.test(n)) {
      return { name: n, title: parts.slice(1).join(' ').trim() };
    }
  }

  // 2) 行首姓名段：取前 10 个字内「最后一处连续空白」，其左侧折叠后是 2~4 个汉字。
  //    "陆··军···全国…" 会在第 2 个空白处命中 → 姓名"陆军"；
  //    "于为忠···天津…" 命中第 3 个字后 → 姓名"于为忠"。
  let cut = -1;
  for (const m of line.slice(0, 14).matchAll(/\s{2,}/g)) {
    const idx = m.index ?? 0;
    if (idx > 9) break;
    const cand = collapseSpaces(line.slice(0, idx));
    if (/^[\u4e00-\u9fa5·]{2,4}$/.test(cand) && !NOT_A_NAME.test(cand)) cut = idx;
  }
  if (cut > 0) {
    const title = line.slice(cut).trim();
    if (title) return { name: collapseSpaces(line.slice(0, cut)), title };
  }

  // 3) 单空格分隔：仅当后半段明显是职务时才拆，避免把「珠海市 领导」这类拆坏
  const m = line.match(/^([\u4e00-\u9fa5·]{2,4})\s+(.+)$/);
  if (m && /(长|理|任|席|师|员|监|书|裁|总|部|局|处|科|厅|院|校|行|董|书记|助理|专员|主管|主任|工程师|教授|医生)/.test(m[2])) {
    return { name: m[1], title: m[2].trim() };
  }

  return { name: '', title: line };
}

/** 解析单行：返回 null 表示空行/标题行 */
function parseLine(raw: string): ParsedPerson | null {
  let line = raw.replace(/\u00a0/g, ' ').trim();
  if (!line) return null;

  // 桌标题行（如 "1号桌（17人）"）由上层处理
  if (/^\d+\s*号桌/.test(line)) return null;

  const split = splitNameTitle(line);
  let name = split.name;
  let title = split.title;

  // 判断是否真的是人名：2-4 个汉字（可含 ·），且不含机构/职务关键词
  const nameLike = /^[\u4e00-\u9fa5·]{2,4}$/.test(name) && !/(领导|负责人|专员|公司|集团|中心|协会|商会|经理|部长|书记|主席|主任|院长|理事)/.test(name);
  if (!nameLike) {
    name = '';
    title = line;
  }

  let count = 1;
  const countMatch = line.match(/(\d+)\s*人\s*$/);
  if (countMatch && !name) {
    count = Math.max(1, Math.min(20, Number(countMatch[1])));
    title = line.replace(/(\d+)\s*人\s*$/, '').trim();
  }

  // 无名占位：用可辨识的短语作为名牌显示名（去掉职级括号与通用后缀）
  if (!name) {
    let base = title.replace(/[（(].*?[)）]/g, '');
    base = base.replace(/(相关负责人|相关负责人士|代表|等\d*人)$/, '');
    base = base.replace(/(有限公司|股份公司|集团|研究院|科技|创新|技术)(.*)?$/, '$1');
    base = base.trim().slice(0, 12);
    // "珠海市领导"这类保留地域+身份，避免只叫"领导"
    name = base || '嘉宾';
  }

  const tags: string[] = [];
  if (/演讲嘉宾|主讲|特邀/.test(title)) tags.push('演讲嘉宾');
  if (/副部|正厅|副厅/.test(title)) tags.push('领导');

  return {
    name,
    title,
    org: inferOrg(title),
    rank: inferRank(title),
    tags,
    count,
    raw: line,
  };
}

/** 判断某行是否是「名单标题」而非人名：含场馆/宴请/日期等关键词，且不像「姓名 + 职务」 */
function isTitleLine(line: string): boolean {
  if (line.includes('\t')) return false;
  if (/^[\u4e00-\u9fa5·]{2,4}\s{2,}/.test(line)) return false;
  return /(名单|晚宴|午宴|宴会|餐会|会议|座谈会|议程|安排表|签到表|人员表|嘉宾表)/.test(line)
    && !/(董事长|总经理|总裁|主席|书记|部长|局长|市长|主任|总监|经理|处长|厅长|院长|校长)/.test(line);
}

/** 从纯文本（每行一段）解析名单 */
export function parseRosterText(text: string): ParsedRoster {
  const lines = text.split(/\r?\n/);
  const tables: ParsedTable[] = [];
  const warnings: string[] = [];
  let title = '';
  let current: ParsedTable | null = null;

  for (const raw of lines) {
    const line = raw.replace(/\u00a0/g, ' ').trim();
    if (!line) continue;

    const header = line.match(/^(\d+)\s*号桌\s*[（(]\s*(\d+)\s*人\s*[）)]/);
    if (header) {
      current = { name: `第 ${header[1]} 桌`, declaredCount: Number(header[2]), people: [] };
      tables.push(current);
      continue;
    }

    // 名单标题（如「7日红树林厅晚餐名单」）：只在尚未出现任何桌子、且整行明显是标题时识别
    if (!title && !tables.length && !current && isTitleLine(line)) {
      title = line;
      continue;
    }

    const person = parseLine(line);
    if (!person) continue;

    if (!current) {
      current = { name: '第 1 桌', declaredCount: 0, people: [] };
      tables.push(current);
    }
    // 展开"2人"占位行
    for (let i = 0; i < person.count; i++) {
      current.people.push({ ...person, name: person.count > 1 ? `${person.name}${i + 1}` : person.name, count: 1 });
    }
  }

  if (!tables.length) warnings.push('未识别到"N号桌（M人）"分隔，已按连续名单处理');
  tables.forEach((t) => {
    const actual = t.people.reduce((n, p) => n + p.count, 0);
    if (t.declaredCount && actual !== t.declaredCount) {
      warnings.push(`${t.name} 声明 ${t.declaredCount} 人，实际解析 ${actual} 人`);
    }
  });

  return { title, tables, warnings };
}

/** 从 docx 文件读取文本（浏览器端解压 XML） */
export async function readDocxText(file: File): Promise<string> {
  // jszip 只在导入 Word 时才需要，按需加载，避免进首屏包
  const m = await import('jszip');
  const JSZip = (m as unknown as { default?: typeof m }).default ?? m;
  const zip = await JSZip.loadAsync(file);
  const entry = zip.file('word/document.xml');
  if (!entry) throw new Error('docx 缺少 document.xml');
  const xml = await entry.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const paras = doc.getElementsByTagNameNS(ns, 'p');
  const lines: string[] = [];

  for (let i = 0; i < paras.length; i++) {
    let text = '';
    const walk = (node: Element) => {
      for (const child of Array.from(node.children)) {
        const local = child.localName;
        if (child.namespaceURI !== ns) continue;
        if (local === 't') text += child.textContent || '';
        else if (local === 'tab') text += '\t';
        else if (local === 'br') text += '\n';
        else walk(child);
      }
    };
    walk(paras[i]);
    if (text.trim()) lines.push(text);
  }
  return lines.join('\n');
}

/** 将解析结果转换为人员记录（去重后的全量名单） */
export function toPeople(roster: ParsedRoster): Omit<Person, 'id'>[] {
  const nameCount = new Map<string, number>();
  const out: Omit<Person, 'id'>[] = [];
  roster.tables.forEach((t) => {
    t.people.forEach((p) => {
      const n = nameCount.get(p.name) ?? 0;
      nameCount.set(p.name, n + 1);
      // 同名占位（如多个"高新区招商专员"）加序号区分
      const displayName = n === 0 ? p.name : `${p.name}${n + 1}`;
      out.push({
        name: displayName,
        title: p.title,
        org: p.org,
        rank: p.rank,
        tags: p.tags,
        note: p.raw !== p.title ? p.raw : '',
      });
      // 同步 roster 里的名字，保证 importRosterPlan 的 name|title 映射命中
      p.name = displayName;
    });
  });
  return out;
}
