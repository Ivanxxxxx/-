import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Person, SceneType, TableShape } from '../types';
import { SCENE_LABEL, SHAPE_LABEL } from '../types';
import { useStore } from '../store';

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-stone-900/30 p-4" onMouseDown={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-stone-900">{title}</h3>
          <button type="button" className="btn btn-ghost p-1" onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function BatchModal({ onClose }: { onClose: () => void }) {
  const { addTables, project, addShape, setAddShape } = useStore();
  const plan = project.plans.find((p) => p.id === project.activePlanId)!;
  const [count, setCount] = useState(5);
  const [seats, setSeats] = useState(addShape === 'stage' ? 9 : addShape === 'theater' ? 24 : 10);
  return (
    <Modal title="批量生成桌子" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="label">桌型</label>
          <div className="grid grid-cols-4 gap-1.5">
            {(['round', 'rect', 'theater', 'stage'] as TableShape[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setAddShape(s)}
                className={`rounded-lg border px-2 py-1.5 text-xs transition ${addShape === s ? 'border-accent bg-[#fdf0ea] text-accent' : 'border-stone-200 text-stone-600 hover:border-stone-300'}`}
              >
                {SHAPE_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label">桌子数量</label>
          <input type="number" min={1} max={100} className="input" value={count} onChange={(e) => setCount(Number(e.target.value))} />
        </div>
        <div>
          <label className="label">每桌座位数</label>
          <input type="number" min={1} max={60} className="input" value={seats} onChange={(e) => setSeats(Number(e.target.value))} />
        </div>
        <div className="rounded-lg bg-stone-50 p-3 text-xs text-stone-500">
          当前场景：{SCENE_LABEL[plan.scene]}。桌型可自由选择（会议室可放圆桌会议或长条会议桌），生成后可自由拖动。
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (count > 0 && seats > 0) { addTables(count, seats); onClose(); }
            }}
          >
            生成 {count} 桌
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function PersonModal({ personId, onClose }: { personId: string | null; onClose: () => void }) {
  const { project, addPerson, updatePerson } = useStore();
  const existing = project.people.find((p) => p.id === personId);
  const [form, setForm] = useState<Omit<Person, 'id'>>({
    name: '', title: '', org: '', rank: 50, tags: [], note: '', gender: undefined,
  });
  const [tagText, setTagText] = useState('');

  useEffect(() => {
    if (existing) {
      setForm({ name: existing.name, title: existing.title, org: existing.org, rank: existing.rank, tags: existing.tags, note: existing.note, gender: existing.gender });
      setTagText(existing.tags.join('、'));
    } else {
      setForm({ name: '', title: '', org: '', rank: 50, tags: [], note: '', gender: undefined });
      setTagText('');
    }
  }, [existing]);

  const save = () => {
    if (!form.name.trim()) return;
    const payload = { ...form, name: form.name.trim(), tags: tagText.split(/[,，、]/).map((t) => t.trim()).filter(Boolean) };
    if (existing) updatePerson(existing.id, payload);
    else addPerson(payload);
    onClose();
  };

  return (
    <Modal title={existing ? '编辑人员' : '添加人员'} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">姓名 *</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">性别</label>
            <select className="input" value={form.gender ?? ''} onChange={(e) => setForm({ ...form, gender: (e.target.value || undefined) as Person['gender'] })}>
              <option value="">未填写</option><option value="男">男</option><option value="女">女</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label">职务</label>
          <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="如：总经理" />
        </div>
        <div>
          <label className="label">单位</label>
          <input className="input" value={form.org} onChange={(e) => setForm({ ...form, org: e.target.value })} placeholder="如：星辰科技" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">职级权重（越大越靠前）</label>
            <input type="number" className="input" value={form.rank} onChange={(e) => setForm({ ...form, rank: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">标签（顿号分隔）</label>
            <input className="input" value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="主宾、贵宾" />
          </div>
        </div>
        <div>
          <label className="label">备注（忌口 / 特殊需求）</label>
          <input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="如：素食、忌辛辣" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="button" className="btn btn-primary" onClick={save}>保存</button>
        </div>
      </div>
    </Modal>
  );
}

export function NewPlanModal({ onClose }: { onClose: () => void }) {
  const { addPlan } = useStore();
  const [scene, setScene] = useState<SceneType>('round');
  const [name, setName] = useState('');
  return (
    <Modal title="新建方案" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="label">方案名称</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={`${SCENE_LABEL[scene]}方案`} />
        </div>
        <div>
          <label className="label">场景类型</label>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(SCENE_LABEL) as SceneType[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScene(s)}
                className={`rounded-lg border px-3 py-2.5 text-sm transition ${scene === s ? 'border-accent bg-[#fdf0ea] text-accent' : 'border-stone-200 text-stone-600 hover:border-stone-300'}`}
              >
                {SCENE_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="button" className="btn btn-primary" onClick={() => { addPlan(scene, name.trim() || undefined); onClose(); }}>创建</button>
        </div>
      </div>
    </Modal>
  );
}
