import { useCallback, useMemo, useRef, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Grip, Lock, RotateCw, Trash2, Unlock, X } from 'lucide-react';
import type { Door, Person, Seat, TableItem } from '../types';
import { ROLE_COLOR } from '../types';
import { seatedPersonIds, useStore } from '../store';

interface Props {
  captureRef: React.RefObject<HTMLDivElement>;
  placingDoor: boolean;
  onDoorPlaced: () => void;
  onEditPerson: (id: string) => void;
}

interface DragState {
  id: string;
  startX: number;
  startY: number;
  tableX: number;
  tableY: number;
}

/** 名牌 —— 渲染在画布层（与桌子平级），使用世界坐标定位 */
function SeatBadge({
  seat, table, person, showName, onEdit, onSetMain,
}: {
  seat: Seat; table: TableItem; person?: Person; showName: boolean; onEdit: (id: string) => void;
  onSetMain: (tableId: string, seatId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `seat:${table.id}:${seat.id}`,
    data: { tableId: table.id, seatId: seat.id },
  });
  const drag = useDraggable({
    id: `person:${person?.id ?? 'empty'}`,
    data: { type: 'seated', personId: person?.id, tableId: table.id, seatId: seat.id },
    disabled: !person,
  });
  const [hover, setHover] = useState(false);
  const { unassignPerson, selectPerson } = useStore();
  // 世界坐标：桌子不旋转名牌也保持正立
  const pos = { x: table.x + seat.ax, y: table.y + seat.ay };
  const roleColor = ROLE_COLOR[seat.role];
  const displayLabel = seat.etiquette || (seat.role !== 'guest' ? seat.index + 1 : '');

  return (
    <div
      ref={(node) => { setNodeRef(node); drag.setNodeRef(node); }}
      className="absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: pos.x, top: pos.y }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        onClick={() => person && onEdit(person.id)}
        onDoubleClick={() => person && unassignPerson(person.id)}
        onContextMenu={(e) => { e.preventDefault(); onSetMain(table.id, seat.id); }}
        title="右键设为上首位(1号位) · 拖动换位 · 双击移出"
        {...drag.attributes}
        {...drag.listeners}
        className={`group relative flex min-h-[38px] min-w-[64px] max-w-[100px] flex-col items-center justify-center rounded-md border px-1.5 py-1 text-[11px] leading-tight shadow-sm transition-all ${
          isOver
            ? 'scale-110 border-accent bg-[#fdf0ea] ring-2 ring-accent/30'
            : person
              ? 'cursor-grab border-stone-300 bg-white text-stone-800 hover:border-accent active:cursor-grabbing'
              : 'border-dashed border-stone-300 bg-stone-50/90 text-stone-400'
        }`}
      >
        {seat.role === 'host' && (
          <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full border border-white" style={{ background: roleColor }} />
        )}
        {seat.etiquette && (
          <span className="mb-0.5 text-[9px] font-medium leading-none" style={{ color: seat.role === 'host' ? roleColor : '#8a8578' }}>{seat.etiquette}</span>
        )}
        <span className="max-w-full truncate font-medium">{showName && person ? person.name : displayLabel}</span>
        {seat.role === 'host' && <span className="absolute bottom-0 left-1 right-1 h-[2px] rounded-full" style={{ background: roleColor }} />}
      </button>
      {hover && person && (
        <div className="seat-tooltip pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-50 w-52 -translate-x-1/2 rounded-xl border border-stone-200 bg-white p-3 text-left shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-stone-900">{person.name}</span>
            <span className="chip" style={{ color: roleColor, background: `${roleColor}18` }}>{seat.etiquette || '未排位'}</span>
          </div>
          <div className="mt-1.5 space-y-1 text-xs text-stone-500">
            <div>职务：{person.title || '—'}</div>
            <div>单位：{person.org || '—'}</div>
            <div>席位：{table.name} · {seat.etiquette || `第 ${seat.index + 1} 位`} · 右键可设为主位</div>
            {person.tags.length > 0 && <div>标签：{person.tags.join('、')}</div>}
            {person.note && <div className="text-accent">备注：{person.note}</div>}
          </div>
          <button type="button" className="pointer-events-auto mt-2 text-[11px] text-accent hover:underline"
            onClick={() => { selectPerson(person.id); onEdit(person.id); }}>编辑信息 →</button>
        </div>
      )}
    </div>
  );
}

function TableView({
  table, selected, zoom, placingDoor, onDoorPlaced,
}: {
  table: TableItem; selected: boolean; zoom: number; placingDoor: boolean; onDoorPlaced: () => void;
}) {
  const { beginDrag, moveTable, endDrag, selectTable, updateTable, deleteTable, addDoor, rotateTable } = useStore();
  const drag = useRef<DragState | null>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (placingDoor) {
      const rect = (e.currentTarget.closest('[data-canvas]') as HTMLElement)?.getBoundingClientRect();
      if (rect) {
        addDoor((e.clientX - rect.left) / zoom, (e.clientY - rect.top) / zoom, useStore.getState().doorKind);
        onDoorPlaced();
      }
      return;
    }
    selectTable(table.id);
    if (table.locked) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    beginDrag();
    drag.current = { id: table.id, startX: e.clientX, startY: e.clientY, tableX: table.x, tableY: table.y };
  };
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = (e.clientX - drag.current.startX) / zoom;
    const dy = (e.clientY - drag.current.startY) / zoom;
    const snap = (v: number) => Math.round(v / 8) * 8;
    moveTable(drag.current.id, snap(drag.current.tableX + dx), snap(drag.current.tableY + dy));
  };
  const handlePointerUp = () => { if (drag.current) { endDrag(); drag.current = null; } };

  const shapeStyle: React.CSSProperties = table.shape === 'round'
    ? { borderRadius: '50%' }
    : { borderRadius: table.shape === 'theater' ? '6px' : '14px' };

  return (
    <div
      className="absolute"
      style={{ left: table.x, top: table.y, transform: `translate(-50%, -50%) rotate(${table.rotation}deg)` }}
    >
      <div
        data-table={table.id}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`table-shadow relative flex items-center justify-center border-2 transition-shadow ${
          selected ? 'border-accent shadow-[0_0_0_3px_rgba(217,119,87,0.15)]' : 'border-stone-300'
        } ${table.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
        style={{
          ...shapeStyle,
          width: table.w, height: table.h,
          background: table.shape === 'round'
            ? 'radial-gradient(circle at 35% 30%, #fffdfb, #f5f0e9)'
            : 'linear-gradient(145deg, #fffdfb, #f5f0e9)',
        }}
      >
        <div className="pointer-events-none flex flex-col items-center text-center">
          <span className="text-sm font-semibold tracking-tight text-stone-800">{table.name}</span>
          <span className="text-[10px] text-stone-400">{table.seats.length} 座</span>
        </div>
        {selected && (
          <>
            <button type="button" title="旋转 15°"
              className="absolute -right-3 -top-3 flex h-6 w-6 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow hover:text-accent"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => rotateTable(table.id, 15)}>
              <RotateCw size={12} />
            </button>
            <button type="button" title={table.locked ? '解锁' : '锁定'}
              className="absolute -left-3 -top-3 flex h-6 w-6 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow hover:text-accent"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => updateTable(table.id, { locked: !table.locked })}>
              {table.locked ? <Lock size={12} /> : <Unlock size={12} />}
            </button>
            <button type="button" title="删除桌子"
              className="absolute -bottom-3 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow hover:text-red-500"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => deleteTable(table.id)}>
              <Trash2 size={12} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** 门的平面图形：单开/双开/三开/四开，黑色实线表示墙体开口、弧线表示门扇 */
function DoorGlyph({ kind, side }: { kind: Door['kind']; side: Door['side'] }) {
  const panels = kind === 'single' ? 1 : kind === 'double' ? 2 : kind === 'triple' ? 3 : 4;
  const width = panels * 22 + 8;
  // 统一画成水平门，再按 side 旋转
  const rotate = side === 'left' ? 90 : side === 'right' ? -90 : side === 'top' ? 180 : 0;
  const panelW = (width - 8) / panels;
  return (
    <svg width={width} height={30} viewBox={`0 0 ${width} 30`} style={{ transform: `rotate(${rotate}deg)`, overflow: 'visible' }}>
      {/* 门洞（墙体开口） */}
      <line x1={0} y1={15} x2={4} y2={15} stroke="#44403c" strokeWidth={3} />
      <line x1={width - 4} y1={15} x2={width} y2={15} stroke="#44403c" strokeWidth={3} />
      {Array.from({ length: panels }).map((_, i) => {
        const x0 = 4 + i * panelW;
        const x1 = x0 + panelW;
        // 门扇从合页向内开启的弧线
        return (
          <g key={i}>
            <line x1={x0} y1={15} x2={x0} y2={2} stroke="#78716c" strokeWidth={2} />
            <path d={`M ${x0} 2 A ${panelW} ${panelW} 0 0 1 ${x1} 15`} fill="none" stroke="#a8a29e" strokeWidth={1} strokeDasharray="2 2" />
          </g>
        );
      })}
    </svg>
  );
}

function DoorView({ door }: { door: Door }) {
  const { updateDoor, deleteDoor } = useStore();
  return (
    <div className="group absolute -translate-x-1/2 -translate-y-1/2" style={{ left: door.x, top: door.y }}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-col items-center">
        <div className="flex items-center gap-1 rounded-full border border-stone-800 bg-stone-800 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
          <Grip size={11} /> {door.label}
          <button type="button" className="ml-0.5 hidden text-white/60 hover:text-white group-hover:block"
            onClick={(e) => { e.stopPropagation(); deleteDoor(door.id); }}><X size={11} /></button>
        </div>
        <div className="my-1"><DoorGlyph kind={door.kind} side={door.side} /></div>
      </div>
      <div className="absolute left-1/2 top-full z-10 flex -translate-x-1/2 gap-1 rounded border border-stone-200 bg-white p-1 opacity-0 shadow group-hover:opacity-100">
        <select value={door.kind} onChange={(e) => updateDoor(door.id, { kind: e.target.value as Door['kind'] })}
          onClick={(e) => e.stopPropagation()} className="rounded border border-stone-200 px-1 text-[10px]">
          <option value="single">单开门</option><option value="double">双开门</option>
          <option value="triple">三开门</option><option value="four">四开门</option>
        </select>
        <select value={door.side} onChange={(e) => updateDoor(door.id, { side: e.target.value as Door['side'] })}
          onClick={(e) => e.stopPropagation()} className="rounded border border-stone-200 px-1 text-[10px]">
          <option value="top">上方</option><option value="bottom">下方</option>
          <option value="left">左侧</option><option value="right">右侧</option>
        </select>
      </div>
    </div>
  );
}

export default function Canvas({ captureRef, placingDoor, onDoorPlaced, onEditPerson }: Props) {
  const { project, showGrid, showNames, zoom, selectedTableId, selectTable, clearTable } = useStore();
  const plan = project.plans.find((p) => p.id === project.activePlanId)!;
  const seated = useMemo(() => seatedPersonIds(project), [project]);
  const peopleMap = useMemo(() => new Map(project.people.map((p) => [p.id, p])), [project.people]);
  const { setNodeRef, isOver } = useDroppable({ id: 'pool', data: { type: 'pool' } });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const handleCanvasPointerDown = useCallback((e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-table]')) return;
    if (placingDoor) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      useStore.getState().addDoor((e.clientX - rect.left - pan.x) / zoom, (e.clientY - rect.top - pan.y) / zoom, useStore.getState().doorKind);
      onDoorPlaced();
      return;
    }
    selectTable(null);
    panRef.current = { x: pan.x, y: pan.y, px: e.clientX, py: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, [placingDoor, onDoorPlaced, pan, selectTable, zoom]);

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (!panRef.current) return;
    setPan({ x: panRef.current.x + e.clientX - panRef.current.px, y: panRef.current.y + e.clientY - panRef.current.py });
  };
  const handleCanvasPointerUp = () => { panRef.current = null; };

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col bg-[#f4f2ed]">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-stone-200 bg-white px-4 text-xs text-stone-500">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-stone-700">{plan.name}</span>
          <span>{plan.tables.length} 桌 · {plan.tables.reduce((n, t) => n + t.seats.length, 0)} 座 · 未就座 {project.people.length - seated.size} 人</span>
        </div>
        <div className="flex items-center gap-2">
          {placingDoor && <span className="rounded bg-accent px-2 py-0.5 font-medium text-white">点击画布放置门口</span>}
          <span>拖拽空白处平移 · 滚轮缩放</span>
        </div>
      </div>
      <div
        data-canvas
        ref={captureRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.08 : -0.08;
          useStore.getState().setZoom(useStore.getState().zoom + delta);
        }}
        className={`relative min-h-0 flex-1 overflow-hidden ${showGrid ? 'canvas-grid' : 'bg-paper'} ${placingDoor ? 'cursor-crosshair' : 'cursor-grab'}`}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, width: project.canvas.w, height: project.canvas.h }}
        >
          {/* 场地平面图背景 */}
          {plan.floorPlan && (
            <img
              src={plan.floorPlan.dataUrl}
              alt="场地平面图"
              draggable={false}
              className="pointer-events-none absolute select-none"
              style={{
                left: plan.floorPlan.x, top: plan.floorPlan.y,
                width: plan.floorPlan.w, height: plan.floorPlan.h,
                opacity: plan.floorPlan.opacity,
              }}
            />
          )}
          {plan.doors.map((door) => <DoorView key={door.id} door={door} />)}
          {plan.tables.map((table) => <TableView key={table.id} table={table} selected={selectedTableId === table.id} zoom={zoom} placingDoor={placingDoor} onDoorPlaced={onDoorPlaced} />)}
          {/* 名牌渲染在画布层，与桌子平级，使用世界坐标 */}
          {plan.tables.flatMap((table) => table.seats.map((seat) => (
            <SeatBadge key={seat.id} seat={seat} table={table}
              person={seat.personId ? peopleMap.get(seat.personId) : undefined}
              showName={showNames} onEdit={onEditPerson}
              onSetMain={(tid, sid) => useStore.getState().setMainSeat(tid, sid)} />
          )))}
          {!plan.tables.length && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center text-stone-400">
              <div className="text-lg font-medium">画布还是空的</div>
              <div className="mt-1 text-sm">添加桌子、上传平面图，或载入示例数据</div>
            </div>
          )}
        </div>

        <div className="absolute bottom-4 left-4 flex flex-col gap-2" onPointerDown={(e) => e.stopPropagation()}>
          <div ref={setNodeRef} className={`rounded-lg border px-3 py-2 text-[11px] shadow-sm transition ${isOver ? 'border-accent bg-[#fdf0ea] text-accent' : 'border-stone-200 bg-white/90 text-stone-500'}`}>
            拖到此处 = 移回候场区
          </div>
          {selectedTableId && (
            <button type="button" onClick={() => clearTable(selectedTableId)} className="btn text-xs shadow-sm">清空选中桌子</button>
          )}
        </div>

        <div className="absolute bottom-4 right-4 flex items-center gap-1 rounded-lg border border-stone-200 bg-white/95 px-2 py-1 shadow-sm" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="btn btn-ghost h-6 w-6 p-0" title="缩小" onClick={() => useStore.getState().setZoom(useStore.getState().zoom - 0.1)}>−</button>
          <span className="w-10 text-center text-xs tabular-nums text-stone-600">{Math.round(zoom * 100)}%</span>
          <button type="button" className="btn btn-ghost h-6 w-6 p-0" title="放大" onClick={() => useStore.getState().setZoom(useStore.getState().zoom + 0.1)}>+</button>
          <button type="button" className="btn btn-ghost h-6 px-2 text-[11px]" onClick={() => { setPan({ x: 0, y: 0 }); useStore.getState().setZoom(1); }}>复位</button>
          <button type="button" className="btn btn-ghost h-6 px-2 text-[11px]" onClick={() => setPanelOpen((v) => !v)}>显示</button>
        </div>
        {panelOpen && (
          <div className="absolute bottom-14 right-4 rounded-lg border border-stone-200 bg-white p-3 text-xs shadow-lg" onPointerDown={(e) => e.stopPropagation()}>
            <label className="flex items-center gap-2"><input type="checkbox" checked={showGrid} onChange={() => useStore.getState().toggleGrid()} /> 显示网格</label>
            <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={showNames} onChange={() => useStore.getState().toggleNames()} /> 名牌显示姓名</label>
          </div>
        )}
      </div>
    </div>
  );
}
