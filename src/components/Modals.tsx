import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Person, SceneType, TableShape } from '../types';
import { SCENE_LABEL, SHAPE_LABEL } from '../types';
import { useStore } from '../store';

/** 弹窗外壳：磨砂遮罩 + 纸质卡面 + Esc 关闭 */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: 'rgba(31,28,24,0.32)', backdropFilter: 'blur(3px)' }}
      onMouseDown={onClose}
    >
      <div
        className={`pop-in max-h-[88vh] w-full overflow-y-auto rounded-[16px] border border-line bg-surface p-5 ${wide ? 'max-w-3xl' : 'max-w-md'}`}
        style={{ boxShadow: '0 24px 60px rgba(31,28,24,0.22), 0 2px 8px rgba(31,28,24,0.08)' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
          <button type="button" className="btn-icon -mr-1 -mt-1 h-7 w-7" onClick={onClose} aria-label="关闭"><X size={15} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** 可选卡片按钮（桌型 / 场景） */
function OptionCard({ on, onClick, children, hint }: { on: boolean; onClick: () => void; children: React.ReactNode; hint?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[10px] border px-2.5 py-2 text-left text-[12px] transition-all duration-150 ${
        on
          ? 'border-accent bg-accent-soft font-medium text-accent'
          : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-surface-2 hover:text-ink'
      }`}
    >
      <span className="block leading-tight">{children}</span>
      {hint && <span className={`mt-0.5 block text-[10px] ${on ? 'text-accent/70' : 'text-ink-mute'}`}>{hint}</span>}
    </button>
  );
}

/** 底部按钮区 */
function Footer({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-end gap-2 border-t border-line pt-3">{children}</div>;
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
              <OptionCard key={s} on={addShape === s} onClick={() => setAddShape(s)}>{SHAPE_LABEL[s]}</OptionCard>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">桌子数量</label>
            <input type="number" min={1} max={100} className="input" value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </div>
          <div>
            <label className="label">每桌座位数</label>
            <input type="number" min={1} max={60} className="input" value={seats} onChange={(e) => setSeats(Number(e.target.value))} />
          </div>
        </div>
        <div className="rounded-[10px] border border-line bg-surface-2 p-3 text-[11.5px] leading-relaxed text-ink-soft">
          当前场景：<b className="font-semibold text-ink">{SCENE_LABEL[plan.scene]}</b>。桌型可自由选择（会议室可放圆桌会议或长条会议桌），生成后可自由拖动。
        </div>
        <Footer>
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
        </Footer>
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
        <div className="grid grid-cols-[1fr_100px] gap-3">
          <div>
            <label className="label">姓名 *</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
          </div>
          <div>
            <label className="label">性别</label>
            <select className="input" value={form.gender ?? ''} onChange={(e) => setForm({ ...form, gender: (e.target.value || undefined) as Person['gender'] })}>
              <option value="">未填写</option><option value="男">男</option><option value="女">女</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">职务</label>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="如：总经理" />
          </div>
          <div>
            <label className="label">单位</label>
            <input className="input" value={form.org} onChange={(e) => setForm({ ...form, org: e.target.value })} placeholder="如：星辰科技" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">职级权重</label>
            <input type="number" className="input" value={form.rank} onChange={(e) => setForm({ ...form, rank: Number(e.target.value) })} />
            <p className="mt-1 text-[10px] text-ink-mute">越大越靠前，主位优先</p>
          </div>
          <div>
            <label className="label">标签</label>
            <input className="input" value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="主宾、贵宾" />
            <p className="mt-1 text-[10px] text-ink-mute">顿号或逗号分隔</p>
          </div>
        </div>
        <div>
          <label className="label">备注（忌口 / 特殊需求）</label>
          <input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="如：素食、忌辛辣" />
        </div>
        <Footer>
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="button" className="btn btn-primary" onClick={save}>保存</button>
        </Footer>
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
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`${SCENE_LABEL[scene]}方案`}
            onKeyDown={(e) => { if (e.key === 'Enter') { addPlan(scene, name.trim() || undefined); onClose(); } }}
          />
        </div>
        <div>
          <label className="label">场景类型</label>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(SCENE_LABEL) as SceneType[]).map((s) => (
              <OptionCard key={s} on={scene === s} onClick={() => setScene(s)}>{SCENE_LABEL[s]}</OptionCard>
            ))}
          </div>
        </div>
        <Footer>
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="button" className="btn btn-primary" onClick={() => { addPlan(scene, name.trim() || undefined); onClose(); }}>创建</button>
        </Footer>
      </div>
    </Modal>
  );
}
