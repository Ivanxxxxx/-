import { useMemo, useRef, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { Download, Eraser, FileSpreadsheet, Pencil, Plus, Search, Trash2, Upload, Users } from 'lucide-react';
import type { Person } from '../types';
import { seatedPersonIds, useStore } from '../store';
import { downloadRosterTemplate, exportPlanSheet, parseRoster } from '../lib/export';

function PersonCard({ person, onEdit }: { person: Person; onEdit: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `person:${person.id}`,
    data: { type: 'pool', personId: person.id },
  });
  const { deletePerson, unassignPerson, selectedPersonId, selectPerson } = useStore();
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => selectPerson(person.id)}
      className={`group relative cursor-grab rounded-lg border bg-white px-2.5 py-2 text-xs shadow-sm transition-all active:cursor-grabbing ${
        isDragging ? 'opacity-30' : ''
      } ${selectedPersonId === person.id ? 'border-accent ring-1 ring-accent/30' : 'border-stone-200 hover:border-stone-300'}`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="truncate font-semibold text-stone-800">{person.name}</span>
        <span className="shrink-0 text-[10px] text-stone-400">{person.rank}</span>
      </div>
      <div className="mt-0.5 truncate text-[11px] text-stone-500">{person.title || '未填写职务'}</div>
      {person.tags.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {person.tags.map((tag) => <span key={tag} className="chip">{tag}</span>)}
        </div>
      )}
      <div className="absolute right-1.5 top-1.5 hidden gap-0.5 group-hover:flex">
        <button type="button" title="编辑" className="rounded bg-white p-0.5 text-stone-400 hover:text-accent" onClick={(e) => { e.stopPropagation(); onEdit(person.id); }}>
          <Pencil size={12} />
        </button>
        <button type="button" title="移出座位" className="rounded bg-white p-0.5 text-stone-400 hover:text-accent" onClick={(e) => { e.stopPropagation(); unassignPerson(person.id); }}>
          <Download size={12} className="rotate-180" />
        </button>
        <button type="button" title="删除" className="rounded bg-white p-0.5 text-stone-400 hover:text-red-500" onClick={(e) => { e.stopPropagation(); deletePerson(person.id); }}>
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

  return (
    <aside className="flex w-[264px] shrink-0 flex-col border-r border-stone-200 bg-[#fdfcf9]">
      <div className="border-b border-stone-200 p-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-stone-800"><Users size={15} /> 名单</h2>
          <span className="text-xs text-stone-400">{project.people.length} 人</span>
        </div>
        <div className="relative mt-2.5">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索姓名 / 职务 / 单位"
            className="input pl-8"
          />
        </div>
        <div className="mt-2 flex gap-1">
          <button type="button" className={`btn flex-1 py-1.5 text-xs ${tab === 'all' ? 'btn-primary' : ''}`} onClick={() => setTab('all')}>全部</button>
          <button type="button" className={`btn flex-1 py-1.5 text-xs ${tab === 'pool' ? 'btn-primary' : ''}`} onClick={() => setTab('pool')}>候场区 {project.people.length - seated.size}</button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {filtered.length === 0 ? (
          <div className="mt-10 text-center text-xs text-stone-400">
            <Users size={28} className="mx-auto mb-2 text-stone-300" />
            <div>{project.people.length ? '没有匹配的人员' : '还没有名单'}</div>
            <div className="mt-1">上传 Word / Excel 或手动添加</div>
          </div>
        ) : (
          filtered.map((p) => (
            <div key={p.id} className="relative">
              <PersonCard person={p} onEdit={onEdit} />
              {seated.has(p.id) && (
                <span className="pointer-events-none absolute left-2 top-2 rounded bg-[#788c5d] px-1 text-[9px] font-medium text-white">已就座</span>
              )}
            </div>
          ))
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5 border-t border-stone-200 p-2.5">
        <button type="button" className="btn py-1.5 text-xs" onClick={() => fileRef.current?.click()}><Upload size={13} /> 上传名单</button>
        <button type="button" className="btn py-1.5 text-xs" onClick={onAdd}><Plus size={13} /> 手动添加</button>
        <button type="button" className="btn py-1.5 text-xs" onClick={() => downloadRosterTemplate()}><FileSpreadsheet size={13} /> 模板下载</button>
        <button type="button" className="btn py-1.5 text-xs" onClick={() => exportPlanSheet(plan, project.people)}><Download size={13} /> 座位清单</button>
        <button
          type="button"
          className="btn col-span-2 py-1.5 text-xs text-red-600 hover:border-red-300 hover:bg-red-50"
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
