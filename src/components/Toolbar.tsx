import { useRef, useState } from 'react';
import {
  Camera, ChevronDown, Copy, DoorOpen, FileJson, Grid2X2, ImagePlus, LayoutGrid, LayoutTemplate,
  Palette, Plus, Redo2, Sparkles, Trash2, Undo2, Upload, ClipboardList, Hash, Boxes, Check, Eraser,
} from 'lucide-react';
import type { DoorKind, SceneType, TableShape } from '../types';
import { CANVAS_COLOR_GROUPS, DOOR_KIND_LABEL, SCENE_DESC, SCENE_LABEL, SHAPE_LABEL, THEME } from '../types';
import { useStore } from '../store';
import Popover from './Popover';
import { captureCanvas, exportCanvasPdf, exportProject } from '../lib/export';
import { textOn } from '../lib/theme';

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

const Divider = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-line" />;
const GroupLabel = ({ children }: { children: React.ReactNode }) => (
  <span className="hidden shrink-0 pl-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-mute 2xl:inline">{children}</span>
);

export default function Toolbar({
  captureRef, placingDoor, setPlacingDoor, onBatch, onNewPlan, onFloorPlan, onRosterImport,
  assetsOpen, onToggleAssets,
}: Props) {
  const {
    project, past, future, undo, redo, addTable, setProjectName, loadSample,
    switchPlan, duplicatePlan, deletePlan, renamePlan, autoSeat, applyDoorRoles, clearAllSeats, clearAllTables, clearZonesAndDecors, changeScene, notify,
    doorKind, setDoorKind, setCanvasColor, applySceneTemplate, addShape, setAddShape,
  } = useStore();
  const [planMenu, setPlanMenu] = useState(false);
  const [colorMenu, setColorMenu] = useState(false);
  const [clearMenu, setClearMenu] = useState(false);
  const clearBtnRef = useRef<HTMLButtonElement>(null);
  const colorBtnRef = useRef<HTMLButtonElement>(null);
  const planBtnRef = useRef<HTMLButtonElement>(null);
  const [capturing, setCapturing] = useState(false);
  const [exportMenu, setExportMenu] = useState(false);
  const exportBtnRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const plan = project.plans.find((p) => p.id === project.activePlanId)!;

  const handleExport = async (kind: 'hd' | 'ultra' | 'pdf') => {
    if (!captureRef.current) return;
    setExportMenu(false);
    setCapturing(true);
    const name = project.name || '宴会';
    try {
      if (kind === 'pdf') {
        const info = await exportCanvasPdf(captureRef.current, name);
        notify(`已导出 PDF（A3），画面 ${info.pixelW}×${info.pixelH} 像素`);
      } else {
        const info = await captureCanvas(captureRef.current, name, kind);
        notify(`已导出 ${info.pixelW}×${info.pixelH} 图片（${info.scale.toFixed(1)} 倍，${(info.bytes / 1048576).toFixed(1)}MB）`);
      }
    } catch {
      notify(kind === 'pdf' ? 'PDF 导出失败，请重试' : '截图失败，请重试');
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
    <header className="relative z-30 shrink-0 border-b border-line bg-surface">
      <div className="flex h-[52px] items-center gap-2.5 px-3.5">
        {/* 品牌 */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-ink text-white">
            <LayoutGrid size={15} strokeWidth={2.2} />
          </div>
          <div className="leading-none">
            <div className="text-[13px] font-semibold tracking-tight text-ink">宴席排座</div>
            <div className="mt-[3px] text-[9px] font-medium uppercase tracking-[0.18em] text-ink-mute">Seating Studio</div>
          </div>
        </div>

        <Divider />

        {/* 宴会名 + 方案 */}
        <input
          value={project.name}
          onChange={(e) => setProjectName(e.target.value)}
          className="w-40 rounded-[8px] border border-transparent bg-transparent px-2 py-1 text-[13px] font-medium text-ink outline-none transition hover:border-line focus:border-accent"
          title="宴会名称"
        />

        <div className="shrink-0">
          <button
            ref={planBtnRef}
            type="button"
            className="flex h-[30px] max-w-[190px] items-center gap-1 rounded-[9px] border border-line bg-surface-2 px-2 text-[11px] font-medium text-ink-soft transition hover:border-line-strong hover:text-ink"
            onClick={() => setPlanMenu((v) => !v)}
            title="切换方案"
          >
            <span className="truncate">{plan.name}</span>
            <span className="shrink-0 rounded bg-[#efece4] px-1 text-[9px] text-ink-mute">{SCENE_LABEL[plan.scene]}</span>
            <ChevronDown size={12} className="shrink-0 text-ink-mute" />
          </button>
          {planMenu && (
            <Popover anchorEl={planBtnRef.current} onClose={() => setPlanMenu(false)} width={288} scroll>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-mute">方案列表 · {project.plans.length}</div>
              {project.plans.map((p) => (
                <div key={p.id} className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] ${p.id === plan.id ? 'bg-accent-soft text-accent' : 'text-ink-soft hover:bg-surface-2'}`}>
                  <button type="button" className="flex-1 truncate text-left" onClick={() => { switchPlan(p.id); setPlanMenu(false); }}>
                    {p.name} <span className="ml-1 text-[10px] text-ink-mute">{SCENE_LABEL[p.scene]}</span>
                  </button>
                  <button type="button" title="重命名" className="hidden text-ink-mute hover:text-accent group-hover:block" onClick={() => { const name = window.prompt('方案名称', p.name); if (name?.trim()) renamePlan(p.id, name.trim()); }}>
                    <PencilIcon />
                  </button>
                  <button type="button" title="复制" className="hidden text-ink-mute hover:text-accent group-hover:block" onClick={() => duplicatePlan(p.id)}><Copy size={12} /></button>
                  <button type="button" title="删除" className="hidden text-ink-mute hover:text-red-500 group-hover:block" onClick={() => deletePlan(p.id)}><Trash2 size={12} /></button>
                </div>
              ))}
              <button type="button" className="mt-1 flex w-full items-center gap-1.5 rounded-lg border-t border-line px-2 py-2 text-[12px] font-medium text-accent hover:bg-surface-2" onClick={() => { onNewPlan(); setPlanMenu(false); }}>
                <Plus size={12} /> 新建方案
              </button>
            </Popover>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <button type="button" className="btn-icon" title="撤销 (Ctrl+Z)" disabled={!past.length} onClick={undo}><Undo2 size={15} /></button>
          <button type="button" className="btn-icon" title="重做 (Ctrl+Shift+Z)" disabled={!future.length} onClick={redo}><Redo2 size={15} /></button>
          <Divider />
          <button
            type="button"
            className={`btn ${assetsOpen ? 'border-accent bg-accent-soft text-accent' : ''}`}
            onClick={onToggleAssets}
            title="打开素材库：桌椅 / 舞台 / 区域 / 装饰"
          >
            <Boxes size={13} /> 素材库
          </button>
          <button type="button" className="btn" onClick={handleTemplate} title="按当前场景一键生成舞台、分区、桌椅布局">
            <LayoutTemplate size={13} /> 场景模板
          </button>
          <button type="button" className="btn" onClick={loadSample} title="载入一份示例名单与排位"><Sparkles size={13} /> 示例</button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}><Upload size={13} /> 导入</button>
          <button type="button" className="btn" onClick={() => exportProject(project)}><FileJson size={13} /> 保存</button>
          <div className="relative shrink-0">
            <button
              ref={exportBtnRef}
              type="button"
              className="btn btn-primary"
              disabled={capturing}
              onClick={() => setExportMenu((v) => !v)}
              title="导出高清图片或 PDF"
            >
              <Camera size={13} /> {capturing ? '导出中…' : '导出'} <ChevronDown size={11} />
            </button>
            {exportMenu && (
              <Popover anchorEl={exportBtnRef.current} onClose={() => setExportMenu(false)} width={252}>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-mute">导出座位表 · 含全部桌子</div>
                <MenuItem label="高清图片 PNG（推荐）" hint="3 倍分辨率，适合微信发送、投屏" onClick={() => handleExport('hd')} />
                <MenuItem label="超清图片 PNG" hint="4 倍分辨率，适合大幅打印（文件较大）" onClick={() => handleExport('ultra')} />
                <div className="my-1 h-px bg-line" />
                <MenuItem label="PDF 文档（A3 横版）" hint="按 A3 排版，可直接打印或存档" onClick={() => handleExport('pdf')} />
              </Popover>
            )}
          </div>
        </div>
      </div>

      <div className="relative border-t border-line bg-surface-2">
        <div className="no-scrollbar flex h-[44px] items-center gap-1.5 overflow-x-auto px-3.5 py-1.5 [&>*]:shrink-0">
        <GroupLabel>场景</GroupLabel>
        <div className="seg">
          {scenes.map((s) => (
            <button
              key={s}
              type="button"
              data-on={plan.scene === s}
              onClick={() => changeScene(s)}
              title={`${SCENE_LABEL[s]}：${SCENE_DESC[s]}`}
            >
              {SCENE_LABEL[s]}
            </button>
          ))}
        </div>
        {plan.scene === 'auditorium' && (
          <button
            type="button"
            className="btn btn-ghost text-accent"
            onClick={() => useStore.getState().addTableOfShape('stage', 9)}
            title="在画布中央加一座带 9 个主席台座位的舞台"
          >
            <Plus size={13} /> 加舞台
          </button>
        )}

        <Divider />
        <GroupLabel>桌子</GroupLabel>
        <div className="flex h-[30px] items-center rounded-[9px] border border-line bg-surface pl-1.5 pr-0.5">
          <select
            value={addShape}
            onChange={(e) => { setAddShape(e.target.value as TableShape); notify(`新增桌型：${SHAPE_LABEL[e.target.value as TableShape]}`); }}
            className="mr-1 bg-transparent text-[11px] font-medium text-ink-soft outline-none"
            title="新增桌子时使用的桌型"
          >
            {(['round', 'rect', 'theater', 'stage'] as TableShape[]).map((s) => (
              <option key={s} value={s}>{SHAPE_LABEL[s]}</option>
            ))}
          </select>
          <button type="button" className="flex h-[24px] items-center gap-0.5 rounded-[6px] bg-[#efece4] px-1.5 text-[11px] font-medium text-ink-soft transition hover:bg-[#e7e3d9] hover:text-ink" onClick={addTable}>
            <Plus size={11} /> 加一桌
          </button>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onBatch}><Grid2X2 size={13} /> 批量生成</button>
        <button type="button" className="btn border-accent/40 bg-accent-soft text-accent hover:border-accent hover:bg-accent-soft" onClick={onRosterImport}>
          <ClipboardList size={13} /> 按名单建桌排位
        </button>
        <button type="button" className="btn btn-ghost" onClick={onFloorPlan}><ImagePlus size={13} /> 上传平面图</button>

        {/* 清空类操作收进一个菜单，避免工具栏堆一排危险按钮 */}
        <div>
          <button ref={clearBtnRef} type="button" className={`btn btn-ghost ${clearMenu ? 'bg-[#efece4] text-ink' : 'text-[#b04a3a]'}`} onClick={() => setClearMenu((v) => !v)} title="清空座位 / 桌子 / 分区素材">
            <Eraser size={13} /> 清空 <ChevronDown size={11} className="opacity-60" />
          </button>
          {clearMenu && (
            <Popover anchorEl={clearBtnRef.current} onClose={() => setClearMenu(false)} width={228}>
                <MenuItem
                  label="清空座位" hint="保留桌子，只撤下所有人"
                  onClick={() => { setClearMenu(false); clearAllSeats(); notify('已清空所有座位'); }}
                />
                <MenuItem
                  label="清空桌子" hint="连桌子带座位一起删"
                  danger
                  onClick={() => {
                    setClearMenu(false);
                    if (window.confirm('确定清除当前方案的所有桌子吗？此操作可撤销。')) clearAllTables();
                  }}
                />
                <MenuItem
                  label="清空分区与素材" hint="分区色块与装饰素材（不动桌子）"
                  onClick={() => { setClearMenu(false); clearZonesAndDecors(); }}
                />
                <div className="my-1 h-px bg-line" />
                <MenuItem
                  label="全部清空" hint="桌子 + 分区 + 素材（可撤销）"
                  danger
                  onClick={() => {
                    setClearMenu(false);
                    if (window.confirm('确定清空画布上的桌子、分区与素材吗？人员名单会保留。此操作可撤销。')) {
                      clearAllTables();
                      clearZonesAndDecors();
                    }
                  }}
                />
            </Popover>
          )}
        </div>

        <Divider />
        <GroupLabel>门口</GroupLabel>
        <div className={`flex h-[30px] items-center gap-1 rounded-[9px] border px-1.5 transition ${placingDoor ? 'border-accent bg-accent-soft' : 'border-line bg-surface'}`}>
          <DoorOpen size={12} className={placingDoor ? 'text-accent' : 'text-ink-mute'} />
          <select value={doorKind} onChange={(e) => setDoorKind(e.target.value as DoorKind)} title="门口形状"
            className="bg-transparent text-[11px] font-medium text-ink-soft outline-none">
            {(Object.keys(DOOR_KIND_LABEL) as DoorKind[]).map((k) => <option key={k} value={k}>{DOOR_KIND_LABEL[k]}</option>)}
          </select>
          <button type="button" className={`rounded-[6px] px-1.5 py-[2px] text-[11px] font-medium transition ${placingDoor ? 'bg-accent text-white' : 'bg-[#efece4] text-ink-soft hover:bg-[#e7e3d9]'}`} onClick={() => setPlacingDoor(!placingDoor)}>放置</button>
        </div>

        <Divider />
        <GroupLabel>配色</GroupLabel>
        <div>
          <button ref={colorBtnRef} type="button" className="btn btn-ghost" onClick={() => setColorMenu((v) => !v)} title="画布背景色（桌面与名牌会自动适配）">
            <Palette size={13} /> 背景色
            <span className="h-3 w-3 rounded-[3px] border border-black/10" style={{ background: plan.backgroundColor ?? THEME.canvasBg }} />
          </button>
          {colorMenu && (
            <Popover anchorEl={colorBtnRef.current} onClose={() => setColorMenu(false)} width={288}>
              <div className="p-1.5">
                <div className="flex items-center justify-between px-1 pb-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-mute">画布背景色</span>
                  <button type="button" className="text-[10px] font-medium text-accent hover:underline"
                    onClick={() => { setCanvasColor(undefined); setColorMenu(false); }}>恢复默认</button>
                </div>
                {CANVAS_COLOR_GROUPS.map((g) => (
                  <div key={g.name} className="mb-2">
                    <div className="px-1 pb-1 text-[10px] text-ink-mute">{g.name}</div>
                    <div className="flex flex-wrap gap-1.5 px-1">
                      {g.colors.map((c) => {
                        const active = (plan.backgroundColor ?? THEME.canvasBg).toLowerCase() === c.value.toLowerCase();
                        return (
                          <button
                            key={c.value}
                            type="button"
                            title={c.name}
                            onClick={() => { setCanvasColor(c.value === THEME.canvasBg ? undefined : c.value); setColorMenu(false); }}
                            className={`relative h-7 w-7 rounded-lg border transition hover:scale-110 ${active ? 'ring-2 ring-accent ring-offset-1' : 'border-black/10'}`}
                            style={{ background: c.value }}
                          >
                            {active && (
                              <span className="absolute inset-0 flex items-center justify-center" style={{ color: textOn(c.value) }}>
                                <Check size={11} strokeWidth={3} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div className="mt-1 flex items-center justify-between border-t border-line px-1 pt-2">
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-ink-soft">
                    <input
                      type="color"
                      value={plan.backgroundColor ?? THEME.canvasBg}
                      onChange={(e) => setCanvasColor(e.target.value)}
                      className="h-6 w-9 cursor-pointer rounded border border-line bg-surface p-0"
                      title="任意取色"
                    />
                    自定义取色
                  </label>
                  <span className="text-[10px] text-ink-mute">桌面 / 名牌自动适配</span>
                </div>
              </div>
            </Popover>
          )}
        </div>

        <Divider />
        <GroupLabel>排位</GroupLabel>
        <button type="button" className="btn btn-ghost" onClick={applyDoorRoles} title="按当前主位重新生成 1、2、3… 号位"><Hash size={13} /> 重排位次</button>
        <button type="button" className="btn border-moss/30 bg-[#eef1e7] text-moss hover:border-moss/50 hover:bg-[#e6ebdc]" onClick={autoSeat}>
          <Sparkles size={13} /> 按职务一键排位
        </button>
        <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={(e) => { handleImport(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-surface-2 to-transparent" />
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

/** 下拉菜单项：标题 + 一句说明 */
function MenuItem({ label, hint, danger, onClick }: { label: string; hint?: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full flex-col items-start gap-[1px] rounded-[8px] px-2 py-1.5 text-left transition hover:bg-surface-2 ${danger ? 'text-[#b04a3a]' : 'text-ink'}`}
    >
      <span className="text-[12px] font-medium">{label}</span>
      {hint && <span className="text-[10px] leading-tight text-ink-mute">{hint}</span>}
    </button>
  );
}
