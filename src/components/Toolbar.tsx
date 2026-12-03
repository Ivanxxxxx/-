import { useRef, useState } from 'react';
import {
  Camera, ChevronDown, Copy, DoorOpen, FileJson, Grid2X2, ImagePlus, LayoutGrid, LayoutTemplate,
  Palette, Plus, Redo2, Sparkles, Trash2, Undo2, Upload, ClipboardList, Hash, Boxes,
} from 'lucide-react';
import type { DoorKind, SceneType, TableShape } from '../types';
import { CANVAS_COLOR_GROUPS, DOOR_KIND_LABEL, SCENE_DESC, SCENE_LABEL, SHAPE_LABEL, THEME } from '../types';
import { useStore } from '../store';
import { captureCanvas, exportProject } from '../lib/export';

interface Props {
  captureRef: React.RefObject<HTMLDivElement>;
  placingDoor: boolean;
  setPlacingDoor: (v: boolean) => void;
  onBatch: () => void;
  onNewPlan: () => void;
  onFloorPlan: () => void;
  onRosterImport: () => void;
  assetsOpen: boolean;
  onToggleAssets: () => void;
}

export default function Toolbar({
  captureRef, placingDoor, setPlacingDoor, onBatch, onNewPlan, onFloorPlan, onRosterImport,
  assetsOpen, onToggleAssets,
}: Props) {
  const {
    project, past, future, undo, redo, addTable, setProjectName, loadSample,
    switchPlan, duplicatePlan, deletePlan, renamePlan, autoSeat, applyDoorRoles, clearAllSeats, clearAllTables, changeScene, notify,
    doorKind, setDoorKind, setCanvasColor, applySceneTemplate, addShape, setAddShape,
  } = useStore();
  const [planMenu, setPlanMenu] = useState(false);
  const [colorMenu, setColorMenu] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const plan = project.plans.find((p) => p.id === project.activePlanId)!;

  const handleCapture = async () => {
    if (!captureRef.current) return;
    setCapturing(true);
    try {
      await captureCanvas(captureRef.current, project.name || '宴会');
      notify('座位表图片已导出');
    } catch {
      notify('截图失败，请重试');
    } finally {
      setCapturing(false);
    }
  };

  const handleImport = async (file?: File) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data.plans || !data.people) throw new Error('格式错误');
      useStore.getState().replaceProject(data);
      notify('方案已导入');
    } catch {
      notify('导入失败：不是有效的座位方案文件');
    }
  };

  const scenes: SceneType[] = ['round', 'long', 'meeting', 'auditorium'];

  const handleTemplate = () => {
    const hasContent = plan.tables.length > 0 || (plan.zones?.length ?? 0) > 0 || (plan.decors?.length ?? 0) > 0;
    if (hasContent && !window.confirm(`将用「${SCENE_LABEL[plan.scene]}」模板替换当前桌椅、分区与素材，确定继续吗？（可撤销）`)) return;
    applySceneTemplate();
  };

  return (
    <header className="z-30 shrink-0 border-b border-stone-200 bg-white">
      <div className="flex h-14 items-center gap-3 overflow-x-auto px-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
            <LayoutGrid size={17} />
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight tracking-tight text-stone-900">宴席排座</div>
            <div className="text-[10px] text-stone-400">Seating Planner</div>
          </div>
        </div>

        <div className="h-6 w-px bg-stone-200" />

        <input
          value={project.name}
          onChange={(e) => setProjectName(e.target.value)}
          className="w-44 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-stone-700 outline-none hover:border-stone-200 focus:border-accent"
          title="宴会名称"
        />

        <div className="relative">
          <button type="button" className="btn py-1.5 text-xs" onClick={() => setPlanMenu((v) => !v)}>
            {plan.name} <ChevronDown size={12} />
          </button>
          {planMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setPlanMenu(false)} />
              <div className="absolute left-0 top-full z-50 mt-1 w-64 rounded-xl border border-stone-200 bg-white p-1.5 shadow-xl">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">方案列表</div>
                {project.plans.map((p) => (
                  <div key={p.id} className={`group flex items-center rounded-lg px-2 py-1.5 text-xs ${p.id === plan.id ? 'bg-[#fdf0ea] text-accent' : 'text-stone-700 hover:bg-stone-50'}`}>
                    <button type="button" className="flex-1 text-left" onClick={() => { switchPlan(p.id); setPlanMenu(false); }}>
                      {p.name} <span className="ml-1 text-[10px] text-stone-400">{SCENE_LABEL[p.scene]}</span>
                    </button>
                    <button type="button" title="重命名" className="hidden text-stone-400 hover:text-accent group-hover:block" onClick={() => { const name = window.prompt('方案名称', p.name); if (name?.trim()) renamePlan(p.id, name.trim()); }}>
                      <PencilIcon />
                    </button>
                    <button type="button" title="复制" className="hidden text-stone-400 hover:text-accent group-hover:block" onClick={() => duplicatePlan(p.id)}><Copy size={12} /></button>
                    <button type="button" title="删除" className="hidden text-stone-400 hover:text-red-500 group-hover:block" onClick={() => deletePlan(p.id)}><Trash2 size={12} /></button>
                  </div>
                ))}
                <button type="button" className="mt-1 flex w-full items-center gap-1.5 rounded-lg border-t border-stone-100 px-2 py-2 text-xs text-accent hover:bg-stone-50" onClick={() => { onNewPlan(); setPlanMenu(false); }}>
                  <Plus size={12} /> 新建方案
                </button>
              </div>
            </>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <button type="button" className="btn btn-ghost p-2" title="撤销" disabled={!past.length} onClick={undo}><Undo2 size={15} /></button>
          <button type="button" className="btn btn-ghost p-2" title="重做" disabled={!future.length} onClick={redo}><Redo2 size={15} /></button>
          <div className="mx-1 h-6 w-px bg-stone-200" />
          <button
            type="button"
            className={`btn py-1.5 text-xs ${assetsOpen ? 'border-accent bg-[#fdf0ea] text-accent' : ''}`}
            onClick={onToggleAssets}
            title="打开素材库：桌椅 / 舞台 / 区域 / 装饰"
          >
            <Boxes size={13} /> 素材库
          </button>
          <button type="button" className="btn py-1.5 text-xs" onClick={handleTemplate} title="按当前场景一键生成舞台、分区、桌椅布局">
            <LayoutTemplate size={13} /> 场景模板
          </button>
          <button type="button" className="btn py-1.5 text-xs" onClick={loadSample}><Sparkles size={13} /> 示例</button>
          <button type="button" className="btn py-1.5 text-xs" onClick={() => fileRef.current?.click()}><Upload size={13} /> 导入</button>
          <button type="button" className="btn py-1.5 text-xs" onClick={() => exportProject(project)}><FileJson size={13} /> 保存</button>
          <button type="button" className="btn btn-primary py-1.5 text-xs" disabled={capturing} onClick={handleCapture}><Camera size={13} /> {capturing ? '导出中…' : '导出图片'}</button>
        </div>
      </div>

      <div className="flex min-h-10 flex-wrap items-center gap-1 border-t border-stone-100 px-4 py-1 [&>*]:shrink-0">
        <span className="mr-1 text-[11px] text-stone-400">场景</span>
        <div className="flex gap-0.5 rounded-lg bg-stone-100 p-0.5">
          {scenes.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => changeScene(s)}
              title={`${SCENE_LABEL[s]}：${SCENE_DESC[s]}`}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                plan.scene === s ? 'bg-white text-stone-800 shadow-sm' : 'text-stone-500 hover:text-stone-700'
              }`}
            >
              {SCENE_LABEL[s]}
            </button>
          ))}
        </div>
        {plan.scene === 'auditorium' && (
          <button
            type="button"
            className="btn btn-ghost py-1 text-xs text-accent"
            onClick={() => useStore.getState().addTableOfShape('stage', 9)}
            title="在画布中央加一座带 9 个主席台座位的舞台"
          >
            <Plus size={13} /> 加舞台
          </button>
        )}
        <div className="mx-2 h-5 w-px bg-stone-200" />
        <div className="flex items-center gap-0.5 rounded-lg border border-stone-200 px-1 py-0.5" title="选择桌型后添加到画布">
          <select
            value={addShape}
            onChange={(e) => { setAddShape(e.target.value as TableShape); notify(`新增桌型：${SHAPE_LABEL[e.target.value as TableShape]}`); }}
            className="bg-transparent text-[11px] text-stone-600 outline-none"
          >
            {(['round', 'rect', 'theater', 'stage'] as TableShape[]).map((s) => (
              <option key={s} value={s}>{SHAPE_LABEL[s]}</option>
            ))}
          </select>
          <button type="button" className="rounded px-1.5 py-0.5 text-[11px] text-stone-600 hover:bg-stone-100" onClick={addTable}>
            <Plus size={11} className="mr-0.5 inline" />加一桌
          </button>
        </div>
        <button type="button" className="btn btn-ghost py-1 text-xs" onClick={onBatch}><Grid2X2 size={13} /> 批量生成</button>
        <button type="button" className="btn py-1 text-xs font-medium text-accent" onClick={onRosterImport}><ClipboardList size={13} /> 按名单建桌排位</button>
        <button type="button" className="btn btn-ghost py-1 text-xs" onClick={onFloorPlan}><ImagePlus size={13} /> 上传平面图</button>
        <button type="button" className="btn btn-ghost py-1 text-xs text-red-500 hover:text-red-600" onClick={() => { if (window.confirm('确定清除当前方案的所有桌子吗？此操作可撤销。')) clearAllTables(); }}><Trash2 size={13} /> 清空桌子</button>
        <div className="flex items-center gap-0.5 rounded-lg border border-stone-200 px-1.5 py-0.5">
          <DoorOpen size={12} className="text-stone-400" />
          <select value={doorKind} onChange={(e) => setDoorKind(e.target.value as DoorKind)} title="门口形状"
            className="bg-transparent text-[11px] text-stone-600 outline-none">
            {(Object.keys(DOOR_KIND_LABEL) as DoorKind[]).map((k) => <option key={k} value={k}>{DOOR_KIND_LABEL[k]}</option>)}
          </select>
          <button type="button" className={`rounded px-1.5 py-0.5 text-[11px] ${placingDoor ? 'bg-accent text-white' : 'text-stone-600 hover:bg-stone-100'}`} onClick={() => setPlacingDoor(!placingDoor)}>放置</button>
        </div>
        <button type="button" className="btn btn-ghost py-1 text-xs" onClick={applyDoorRoles} title="按当前主位重新生成 1、2、3… 号位"><Hash size={13} /> 重排位次</button>
        <div className="relative">
          <button type="button" className="btn btn-ghost py-1 text-xs" onClick={() => setColorMenu((v) => !v)} title="画布背景色"><Palette size={13} /> 背景色</button>
          {colorMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setColorMenu(false)} />
              <div className="absolute left-0 top-full z-50 mt-1 w-[17.5rem] rounded-xl border border-stone-200 bg-white p-2.5 shadow-xl">
                <div className="flex items-center justify-between px-1 pb-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">画布背景色</span>
                  <button type="button" className="text-[10px] font-medium text-accent hover:underline"
                    onClick={() => { setCanvasColor(undefined); setColorMenu(false); }}>恢复默认</button>
                </div>
                {CANVAS_COLOR_GROUPS.map((g) => (
                  <div key={g.name} className="mb-2">
                    <div className="px-1 pb-1 text-[10px] text-stone-400">{g.name}</div>
                    <div className="flex flex-wrap gap-1.5 px-1">
                      {g.colors.map((c) => {
                        const active = (plan.backgroundColor ?? THEME.canvasBg).toLowerCase() === c.value.toLowerCase();
                        return (
                          <button
                            key={c.value}
                            type="button"
                            title={c.name}
                            onClick={() => { setCanvasColor(c.value === THEME.canvasBg ? undefined : c.value); setColorMenu(false); }}
                            className={`relative h-7 w-7 rounded-lg border transition hover:scale-110 ${active ? 'ring-2 ring-accent ring-offset-1' : 'border-stone-300/80'}`}
                            style={{ background: c.value }}
                          >
                            {active && <span className="absolute inset-0 flex items-center justify-center text-[10px] text-white drop-shadow">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div className="mt-1 flex items-center justify-between border-t border-stone-100 px-1 pt-2">
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-stone-600">
                    <input
                      type="color"
                      value={plan.backgroundColor ?? THEME.canvasBg}
                      onChange={(e) => setCanvasColor(e.target.value)}
                      className="h-6 w-9 cursor-pointer rounded border border-stone-200 bg-white p-0"
                      title="任意取色"
                    />
                    自定义取色
                  </label>
                  <span className="text-[10px] text-stone-400">桌面与名牌自动适配</span>
                </div>
              </div>
            </>
          )}
        </div>
        <div className="mx-2 h-5 w-px bg-stone-200" />
        <button type="button" className="btn py-1 text-xs font-medium text-accent" onClick={autoSeat}><Sparkles size={13} /> 按职务一键排位</button>
        <button type="button" className="btn btn-ghost py-1 text-xs" onClick={clearAllSeats}>清空座位</button>
        <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={(e) => { handleImport(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </header>
  );
}

function PencilIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}
