import { useEffect, useMemo, useRef, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { ArrowUpFromLine, ChevronLeft, ChevronRight, Download, Eraser, FileSpreadsheet, Pencil, Plus, Search, Trash2, Upload, Users } from 'lucide-react';
import type { Person } from '../types';
import { seatedPersonIds, useStore } from '../store';
import { downloadRosterTemplate, exportPlanSheet, parseRoster } from '../lib/export';

/** 姓名首字做头像，避免满屏文字没有落点 */
function Initial({ name, active }: { name: string; active: boolean }) {
  return (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[11px] font-semibold ${
        active ? 'bg-accent text-white' : 'bg-[#f1eee6] text-ink-soft'
      }`}
    >
      {name.slice(-2)}
    </span>
  );
}

function PersonCard({ person, onEdit }: { person: Person; onEdit: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `person:${person.id}`,
    data: { type: 'pool', personId: person.id },
  });
  const { deletePerson, unassignPerson, selectedPersonId, selectPerson } = useStore();
  const seated = useStore((s) => {
    const plan = s.project.plans.find((p) => p.id === s.project.activePlanId);
    return !!plan?.tables.some((t) => t.seats.some((x) => x.personId === person.id));
  });
  const active = selectedPersonId === person.id;

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => selectPerson(person.id)}
      className={`group relative flex cursor-grab items-center gap-2 rounded-[10px] border bg-surface px-2 py-[7px] transition-all active:cursor-grabbing ${
        isDragging ? 'opacity-30' : ''
      } ${active ? 'border-accent/60 bg-accent-soft/40' : 'border-line hover:border-line-strong hover:bg-surface-2'}`}
      style={{ boxShadow: 'var(--shadow-sm)' }}
    >
      <Initial name={person.name} active={active} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <span className="truncate text-[12px] font-semibold text-ink">{person.name}</span>
          {seated && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-moss" title="已就座" />}
        </div>
        <div className="mt-[1px] truncate text-[10.5px] text-ink-mute">{person.title || '未填写职务'}</div>
      </div>
      <span className="shrink-0 rounded-[5px] bg-[#f1eee6] px-1 py-[1px] text-[9.5px] font-medium tabular-nums text-ink-mute" title="职级权重">
        {person.rank}
      </span>
      <div className="absolute right-1 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-[7px] bg-surface/95 px-1 py-0.5 shadow-card group-hover:flex">
        <button type="button" title="编辑" className="rounded p-0.5 text-ink-mute hover:text-accent" onClick={(e) => { e.stopPropagation(); onEdit(person.id); }}>
          <Pencil size={12} />
        </button>
        <button type="button" title="移出座位" className="rounded p-0.5 text-ink-mute hover:text-accent" onClick={(e) => { e.stopPropagation(); unassignPerson(person.id); }}>
          <ArrowUpFromLine size={12} />
        </button>
        <button type="button" title="删除" className="rounded p-0.5 text-ink-mute hover:text-[#b04a3a]" onClick={(e) => { e.stopPropagation(); deletePerson(person.id); }}>
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  );
}

export default function PersonPanel({ onAdd, onEdit }: { onAdd: () => void; onEdit: (id: string) => void }) {
  const { project, addPeople, clearPeople, notify } = useStore();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'all' | 'pool'>('all');
  const fileRef = useRef<HTMLInputElement>(null);
  const seated = useMemo(() => seatedPersonIds(project), [project]);
  const plan = project.plans.find((p) => p.id === project.activePlanId)!;

  // 名单折叠状态持久化：小屏或专心排座时可把侧栏收成一条
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('banquet-panel-collapsed') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('banquet-panel-collapsed', collapsed ? '1' : '0'); } catch { /* 忽略 */ }
  }, [collapsed]);

  // Ctrl/Cmd + B 快速收纳/展开
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) {
        const t = e.target as HTMLElement;
        if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
        e.preventDefault();
        setCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  const filtered = project.people.filter((p) => {
    const match = `${p.name}${p.title}${p.org}${p.tags.join('')}`.toLowerCase().includes(query.toLowerCase());
    return match && (tab === 'all' || !seated.has(p.id));
  });

  const handleFile = async (file?: File) => {
    if (!file) return;
    try {
      const people = await parseRoster(file);
      if (!people.length) return notify('未读取到有效人员，请检查名单格式');
      addPeople(people);
      notify(`已导入 ${people.length} 人`);
    } catch {
      notify('名单解析失败，请确认是 Word(.docx)、Excel、CSV 或 TXT 文件');
    }
  };

  const poolCount = project.people.length - seated.size;

  // 折叠态：收成 44px 竖条，点箭头展开
  if (collapsed) {
    return (
      <aside className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-line bg-surface-2 py-2.5">
        <button type="button" className="btn-icon h-7 w-7" title="展开名单" onClick={() => setCollapsed(false)}>
          <ChevronRight size={15} />
        </button>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <span
            className="select-none whitespace-nowrap text-[11px] font-medium tracking-[0.18em] text-ink-soft"
            style={{ writingMode: 'vertical-rl' }}
          >
            名单 · {project.people.length} 人
          </span>
        </div>
        <button type="button" className="btn-icon h-7 w-7" title="上传名单" onClick={() => fileRef.current?.click()}>
          <Upload size={14} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".docx,.xlsx,.xls,.csv,.txt"
          className="hidden"
          onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }}
        />
      </aside>
    );
  }

  return (
    <aside className="flex w-[268px] shrink-0 flex-col border-r border-line bg-surface-2">
      <div className="px-3 pb-2.5 pt-3">
        <div className="flex items-baseline justify-between">
          <h2 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-tight text-ink">
            <Users size={14} className="text-ink-mute" /> 名单
          </h2>
          <div className="flex items-center gap-1">
            <span className="text-[11px] tabular-nums text-ink-mute">
              <b className="font-semibold text-ink-soft">{project.people.length}</b> 人 · 未就座 {poolCount}
            </span>
            <button
              type="button"
              className="btn-icon -mr-1 h-6 w-6"
              title="收起名单（Ctrl+B）"
              onClick={() => setCollapsed(true)}
            >
              <ChevronLeft size={14} />
            </button>
          </div>
        </div>

        <div className="relative mt-2.5">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-mute" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索姓名 / 职务 / 单位"
            className="input pl-7.5"
            style={{ paddingLeft: 28 }}
          />
        </div>

        <div className="seg mt-2 w-full">
          <button type="button" data-on={tab === 'all'} className="flex-1" onClick={() => setTab('all')}>全部 {project.people.length}</button>
          <button type="button" data-on={tab === 'pool'} className="flex-1" onClick={() => setTab('pool')}>候场区 {poolCount}</button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2.5 pb-2">
        {filtered.length === 0 ? (
          <div className="mt-12 px-4 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#f1eee6] text-ink-mute">
              <Users size={20} />
            </div>
            <div className="text-[12px] font-medium text-ink-soft">{project.people.length ? '没有匹配的人员' : '还没有名单'}</div>
            <div className="mt-1 text-[11px] leading-relaxed text-ink-mute">
              {project.people.length ? '换个关键词试试' : '上传 Word / Excel 名单，或先点「示例」看效果'}
            </div>
          </div>
        ) : (
          filtered.map((p) => <PersonCard key={p.id} person={p} onEdit={onEdit} />)
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5 border-t border-line bg-surface p-2.5">
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}><Upload size={13} /> 上传名单</button>
        <button type="button" className="btn" onClick={onAdd}><Plus size={13} /> 手动添加</button>
        <button type="button" className="btn btn-ghost" onClick={async () => { try { await downloadRosterTemplate(); } catch { notify('模板下载失败'); } }}><FileSpreadsheet size={13} /> 模板下载</button>
        <button type="button" className="btn btn-ghost" onClick={async () => { try { await exportPlanSheet(plan, project.people); } catch { notify('座位清单导出失败'); } }}><Download size={13} /> 座位清单</button>
        <button
          type="button"
          className="btn btn-ghost col-span-2 text-[#b04a3a] hover:bg-[#fbf0ed]"
          disabled={!project.people.length}
          title="清空所有人员并卸下座位（可撤销）"
          onClick={() => {
            if (window.confirm(`确认清空全部 ${project.people.length} 人？已就座的人会自动卸下座位。此操作可撤销。`)) {
              clearPeople();
              notify('名单已清空，可用 Ctrl+Z 撤销');
            }
          }}
        ><Eraser size={13} /> 清空名单</button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".docx,.xlsx,.xls,.csv,.txt"
        className="hidden"
        onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }}
      />
    </aside>
  );
}
