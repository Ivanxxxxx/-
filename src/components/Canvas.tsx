import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Grip, Lock, Maximize2, RotateCw, Trash2, Unlock, X } from 'lucide-react';
import type { Decor, Door, Person, Seat, TableItem, Zone } from '../types';
import { DECOR_LABEL, ROLE_COLOR, TABLE_COLORS, THEME, ZONE_COLORS } from '../types';
import { tableBadgeScale, tableSeatSlot } from '../lib/geometry';
import { seatedPersonIds, useStore } from '../store';
import DecorGlyph from './DecorGlyph';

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

/** 名牌 —— 渲染在画布层（与桌子平级），使用世界坐标定位，尺寸随桌子同步缩放 */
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

  // 名牌与桌子同步缩放：尺寸由座位间距决定，永不超过间距 → 不遮挡
  const s = tableBadgeScale(table);
  const slot = tableSeatSlot(table);
  const maxW = Math.max(36, Math.min(92 * s, slot - 8));

  return (
    <div
      ref={(node) => { setNodeRef(node); drag.setNodeRef(node); }}
      className="absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: pos.x, top: pos.y, zIndex: 6 }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        data-seat-badge={table.id}
        data-badge-scale={s.toFixed(2)}
        onClick={() => person && onEdit(person.id)}
        onDoubleClick={() => person && unassignPerson(person.id)}
        onContextMenu={(e) => { e.preventDefault(); onSetMain(table.id, seat.id); }}
        title="右键设为上首位(1号位) · 拖动换位 · 双击移出"
        {...drag.attributes}
        {...drag.listeners}
        className={`group relative flex flex-col items-center justify-center border leading-tight transition-all ${
          isOver
            ? 'scale-110 border-accent bg-[#fdf0ea] ring-2 ring-accent/40'
            : person
              ? 'cursor-grab active:cursor-grabbing'
              : 'border-dashed'
        }`}
        style={{
          fontSize: 11 * s,
          minWidth: 58 * s,
          minHeight: 34 * s,
          maxWidth: maxW,
          padding: `${3.5 * s}px ${6 * s}px`,
          borderRadius: 6 * s,
          ...(isOver
            ? {}
            : person
              ? { background: THEME.badgeBg, borderColor: THEME.badgeBorder, color: THEME.badgeText, boxShadow: '0 1px 3px rgba(28,25,23,0.16)' }
              : { background: 'rgba(255,255,255,0.55)', borderColor: THEME.emptySeat, color: '#78716c' }),
        }}
      >
        {seat.role === 'host' && (
          <span
            className="absolute rounded-full border border-white"
            style={{ left: -3.5 * s, top: -3.5 * s, width: 9 * s, height: 9 * s, background: roleColor }}
          />
        )}
        {/* data-seat-label：截图导出时会被隐藏 */}
        {person && seat.etiquette && (
          <span
            data-seat-label
            className="font-semibold leading-none"
            style={{ fontSize: 9 * s, marginBottom: 2 * s, color: seat.role === 'host' ? roleColor : THEME.badgeLabel }}
          >
            {seat.etiquette}
          </span>
        )}
        <span className={`max-w-full truncate font-semibold ${person ? '' : 'opacity-55'}`}>
          {person ? (showName ? person.name : seat.etiquette || person.name) : seat.index + 1}
        </span>
        {seat.role === 'host' && (
          <span
            className="absolute rounded-full"
            style={{ left: 4 * s, right: 4 * s, bottom: 0, height: 2 * s, background: roleColor }}
          />
        )}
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
  const { beginDrag, moveTable, endDrag, selectTable, updateTable, deleteTable, addDoor, rotateTable, resizeTable, setTableColor } = useStore();
  const drag = useRef<DragState | null>(null);
  const resizeRef = useRef<{ startX: number; startY: number; w: number; h: number; ratio: number } | null>(null);

  const isStage = table.shape === 'stage';
  const isTheater = table.shape === 'theater';

  const handlePointerDown = (e: React.PointerEvent) => {
    if (placingDoor) {
      const rect = (e.currentTarget.closest('[data-canvas]') as HTMLElement)?.getBoundingClientRect();
      if (rect) {
        addDoor((e.clientX - rect.left) / zoom, (e.clientY - rect.top) / zoom, useStore.getState().doorKind);
        onDoorPlaced();
      }
      return;
    }
    e.stopPropagation();
    selectTable(table.id);
    if (table.locked) return;
    e.preventDefault();
    drag.current = { id: table.id, startX: e.clientX, startY: e.clientY, tableX: table.x, tableY: table.y };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = (e.clientX - drag.current.startX) / zoom;
    const dy = (e.clientY - drag.current.startY) / zoom;
    const snap = (v: number) => Math.round(v / 8) * 8;
    moveTable(drag.current.id, snap(drag.current.tableX + dx), snap(drag.current.tableY + dy));
  };
  const handlePointerUp = () => { if (drag.current) { endDrag(); drag.current = null; } };

  // 缩放手柄：从右下角拖拽，圆桌保持等比
  const handleResizeDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    resizeRef.current = {
      startX: e.clientX, startY: e.clientY,
      w: table.w, h: table.h,
      ratio: table.shape === 'round' ? 1 : table.w / table.h,
    };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const handleResizeMove = (e: React.PointerEvent) => {
    if (!resizeRef.current) return;
    const r = resizeRef.current;
    const dw = ((e.clientX - r.startX) / zoom) * 2;
    const dh = ((e.clientY - r.startY) / zoom) * 2;
    const newW = Math.max(80, r.w + dw);
    if (table.shape === 'round') {
      resizeTable(table.id, newW, newW);
    } else {
      resizeTable(table.id, newW, Math.max(60, r.h + dh));
    }
  };
  const handleResizeUp = () => { if (resizeRef.current) { endDrag(); resizeRef.current = null; } };

  const shapeStyle: React.CSSProperties = table.shape === 'round'
    ? { borderRadius: '50%' }
    : { borderRadius: isStage ? '10px' : isTheater ? '8px' : '14px' };

  // 自定义颜色优先；舞台默认用香槟金
  const palette = table.color
    ? TABLE_COLORS.find((c) => c.top === table.color)
    : isStage ? TABLE_COLORS.find((c) => c.name === '香槟金') : undefined;
  const top = palette?.top ?? THEME.tableTop;
  const bottom = palette?.bottom ?? THEME.tableBottom;
  const border = palette?.border ?? THEME.tableBorder;

  let background: string;
  if (isStage) {
    // 舞台：深色背景幕 + 木质台面
    background = `linear-gradient(180deg, #4a3d33 0px, #6f5c48 26px, ${top} 26px, ${bottom} 100%)`;
  } else if (isTheater) {
    background = `repeating-linear-gradient(0deg, rgba(120,113,108,0.09) 0 1px, transparent 1px 84px), linear-gradient(145deg, ${top}, ${bottom})`;
  } else if (table.shape === 'round') {
    background = `radial-gradient(circle at 35% 30%, ${top}, ${bottom})`;
  } else {
    background = `linear-gradient(145deg, ${top}, ${bottom})`;
  }

  return (
    <div
      className="absolute"
      style={{ left: table.x, top: table.y, transform: `translate(-50%, -50%) rotate(${table.rotation}deg)`, zIndex: 2 }}
    >
      <div
        data-table={table.id}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex items-center justify-center border-2 transition-shadow ${
          selected ? 'border-accent shadow-[0_0_0_3px_rgba(217,119,87,0.18)]' : ''
        } ${table.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
        style={{
          ...shapeStyle,
          width: table.w, height: table.h,
          borderColor: selected ? undefined : border,
          background,
          boxShadow: '0 2px 8px rgba(28,25,23,0.14)',
        }}
      >
        {isStage && (
          <>
            <div className="pointer-events-none absolute inset-x-4 top-[7px] h-[2px] rounded-full bg-white/25" />
            {/* 主席台长条桌 */}
            <div
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-[3px] border border-white/60 bg-white/40"
              style={{ bottom: 10, width: '72%', height: 18 }}
            />
            <div className="pointer-events-none absolute inset-x-6 bottom-[3px] h-[3px] rounded-full bg-white/35" />
            <span
              className="pointer-events-none absolute left-3 top-[7px] rounded px-1.5 py-[1px] text-[10px] font-semibold tracking-[0.18em] text-stone-700"
              style={{ background: 'rgba(255,255,255,0.62)' }}
            >
              {table.name}
            </span>
            <span className="pointer-events-none absolute right-3 top-[8px] text-[9px] tracking-[0.2em] text-white/45">STAGE</span>
          </>
        )}
        {isTheater && (
          <span className="pointer-events-none absolute bottom-1 left-2 text-[10px] font-semibold tracking-wider text-stone-500/90">
            {table.name}
          </span>
        )}
        {!isStage && !isTheater && (
          <div className="pointer-events-none flex flex-col items-center text-center">
            <span className="text-sm font-semibold tracking-tight" style={{ color: THEME.tableText }}>{table.name}</span>
            <span className="text-[10px] text-stone-500">{table.seats.length} 座</span>
          </div>
        )}
        {selected && (
          <>
            <button type="button" title="旋转 15°" data-edit-only
              className="absolute -right-3 -top-3 flex h-6 w-6 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow hover:text-accent"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => rotateTable(table.id, 15)}>
              <RotateCw size={12} />
            </button>
            <button type="button" title={table.locked ? '解锁' : '锁定'} data-edit-only
              className="absolute -left-3 -top-3 flex h-6 w-6 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow hover:text-accent"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => updateTable(table.id, { locked: !table.locked })}>
              {table.locked ? <Lock size={12} /> : <Unlock size={12} />}
            </button>
            <button type="button" title="删除桌子" data-edit-only
              className="absolute -bottom-3 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow hover:text-red-500"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => deleteTable(table.id)}>
              <Trash2 size={12} />
            </button>
            {/* 右下角缩放手柄 */}
            <div
              data-resize-handle={table.id}
              data-edit-only
              title="拖动调整大小"
              className="absolute -bottom-2.5 -right-2.5 flex h-6 w-6 cursor-nwse-resize items-center justify-center rounded-full border border-white bg-accent text-white shadow"
              onPointerDown={handleResizeDown}
              onPointerMove={handleResizeMove}
              onPointerUp={handleResizeUp}
              onPointerCancel={handleResizeUp}
            >
              <Maximize2 size={11} />
            </div>
            {/* 桌子颜色选择 */}
            <div
              data-edit-only
              className="absolute left-1/2 top-full z-20 mt-2 flex -translate-x-1/2 gap-1 rounded-lg border border-stone-200 bg-white p-1.5 shadow-lg"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {TABLE_COLORS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  title={c.name}
                  onClick={() => setTableColor(table.id, c.top === THEME.tableTop ? undefined : c.top)}
                  className={`h-4 w-4 rounded-full border ${table.color === c.top ? 'ring-2 ring-accent ring-offset-1' : 'border-stone-300'}`}
                  style={{ background: c.top }}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** 区域：虚线色块（在最底层），标签单独渲染在上层，避免被桌子盖住 */
function ZoneBox({ zone, zoom, selected, onSelect }: { zone: Zone; zoom: number; selected: boolean; onSelect: () => void }) {
  const { moveZone, resizeZone, beginDrag, endDrag } = useStore();
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const rs = useRef<{ px: number; py: number; w: number; h: number } | null>(null);

  const onBodyDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!selected) { onSelect(); return; }
    e.preventDefault();
    drag.current = { px: e.clientX, py: e.clientY, x: zone.x, y: zone.y };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const onBodyMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const snap = (v: number) => Math.round(v / 8) * 8;
    moveZone(zone.id, snap(drag.current.x + (e.clientX - drag.current.px) / zoom), snap(drag.current.y + (e.clientY - drag.current.py) / zoom));
  };
  const onBodyUp = () => { if (drag.current) { endDrag(); drag.current = null; } };

  const onResizeDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    rs.current = { px: e.clientX, py: e.clientY, w: zone.w, h: zone.h };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const onResizeMove = (e: React.PointerEvent) => {
    if (!rs.current) return;
    resizeZone(zone.id, rs.current.w + (e.clientX - rs.current.px) / zoom, rs.current.h + (e.clientY - rs.current.py) / zoom);
  };
  const onResizeUp = () => { if (rs.current) { endDrag(); rs.current = null; } };

  return (
    <div
      data-zone={zone.id}
      onPointerDown={onBodyDown}
      onPointerMove={onBodyMove}
      onPointerUp={onBodyUp}
      onPointerCancel={onBodyUp}
      className="absolute border-2 border-dashed"
      style={{
        left: zone.x, top: zone.y, width: zone.w, height: zone.h,
        borderRadius: 14,
        background: `${zone.color}10`,
        borderColor: selected ? zone.color : `${zone.color}55`,
        zIndex: 1,
        cursor: selected ? 'move' : 'pointer',
      }}
    >
      {selected && (
        <div
          data-zone-handle
          data-edit-only
          className="absolute -bottom-1.5 -right-1.5 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-full border border-white bg-accent text-white shadow"
          title="拖动调整区域大小"
          onPointerDown={onResizeDown}
          onPointerMove={onResizeMove}
          onPointerUp={onResizeUp}
          onPointerCancel={onResizeUp}
        >
          <Maximize2 size={9} />
        </div>
      )}
    </div>
  );
}

/** 区域标签（渲染在桌子之上，保证不被盖住） */
function ZoneTag({ zone, zoom, selected, onSelect }: { zone: Zone; zoom: number; selected: boolean; onSelect: () => void }) {
  const { moveZone, updateZone, deleteZone, beginDrag, endDrag } = useStore();
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const onDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    onSelect();
    e.preventDefault();
    drag.current = { px: e.clientX, py: e.clientY, x: zone.x, y: zone.y };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const snap = (v: number) => Math.round(v / 8) * 8;
    moveZone(zone.id, snap(drag.current.x + (e.clientX - drag.current.px) / zoom), snap(drag.current.y + (e.clientY - drag.current.py) / zoom));
  };
  const onUp = () => { if (drag.current) { endDrag(); drag.current = null; } };

  return (
    <div
      data-zone-tag={zone.id}
      className="absolute flex items-center gap-1"
      style={{ left: zone.x, top: Math.max(4, zone.y - 26), zIndex: 5 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className="flex cursor-move items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-white shadow-sm"
        style={{ background: zone.color }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={(e) => {
          e.stopPropagation();
          const v = window.prompt('区域名称', zone.label);
          if (v?.trim()) updateZone(zone.id, { label: v.trim() });
        }}
        title="拖动标签移动区域 · 双击改名"
      >
        <Grip size={10} className="opacity-70" />
        {zone.label}
      </div>
      {selected && (
        <div data-edit-only className="flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-1 shadow ring-1 ring-stone-200" onPointerDown={(e) => e.stopPropagation()}>
          {ZONE_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.name}
              onClick={() => updateZone(zone.id, { color: c.value })}
              className={`h-3.5 w-3.5 rounded-full border border-white/70 ${zone.color === c.value ? 'ring-2 ring-stone-300' : ''}`}
              style={{ background: c.value }}
            />
          ))}
          <button
            type="button"
            title="删除区域"
            onClick={() => deleteZone(zone.id)}
            className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full text-stone-400 hover:text-red-500"
          >
            <X size={11} />
          </button>
        </div>
      )}
    </div>
  );
}

function DecorView({ decor, selected, zoom, onSelect }: { decor: Decor; selected: boolean; zoom: number; onSelect: () => void }) {
  const { moveDecor, resizeDecor, deleteDecor, beginDrag, endDrag } = useStore();
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const rs = useRef<{ px: number; py: number; w: number; h: number } | null>(null);

  const onDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    onSelect();
    e.preventDefault();
    drag.current = { px: e.clientX, py: e.clientY, x: decor.x, y: decor.y };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const snap = (v: number) => Math.round(v / 8) * 8;
    moveDecor(decor.id, snap(drag.current.x + (e.clientX - drag.current.px) / zoom), snap(drag.current.y + (e.clientY - drag.current.py) / zoom));
  };
  const onUp = () => { if (drag.current) { endDrag(); drag.current = null; } };

  const onResizeDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    rs.current = { px: e.clientX, py: e.clientY, w: decor.w, h: decor.h };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const onResizeMove = (e: React.PointerEvent) => {
    if (!rs.current) return;
    resizeDecor(decor.id, rs.current.w + (e.clientX - rs.current.px) / zoom, rs.current.h + (e.clientY - rs.current.py) / zoom);
  };
  const onResizeUp = () => { if (rs.current) { endDrag(); rs.current = null; } };

  return (
    <div
      data-decor={decor.id}
      className="absolute cursor-grab active:cursor-grabbing"
      style={{
        left: decor.x, top: decor.y, width: decor.w, height: decor.h,
        transform: `translate(-50%, -50%) rotate(${decor.rotation}deg)`,
        zIndex: selected ? 4 : 3,
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      title={decor.label ?? DECOR_LABEL[decor.kind]}
    >
      <div className={`h-full w-full ${selected ? 'ring-2 ring-accent ring-offset-2 ring-offset-transparent rounded-md' : ''}`}>
        <DecorGlyph decor={decor} />
      </div>
      {decor.label && (
        <div className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-white/70 px-1 text-[10px] text-stone-600">
          {decor.label}
        </div>
      )}
      {selected && (
        <>
          <div
            data-edit-only
            className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-white text-red-500 shadow ring-1 ring-stone-200"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); deleteDecor(decor.id); }}
            title="删除素材"
          >
            <X size={11} />
          </div>
          <div
            data-edit-only
            className="absolute -bottom-1.5 -right-1.5 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-full border border-white bg-accent text-white shadow"
            onPointerDown={onResizeDown}
            onPointerMove={onResizeMove}
            onPointerUp={onResizeUp}
            onPointerCancel={onResizeUp}
            title="调整素材大小"
          >
            <Maximize2 size={9} />
          </div>
        </>
      )}
    </div>
  );
}

/** 门的平面图形：单开/双开/三开/四开，黑色实线表示墙体开口、弧线表示门扇 */
function DoorGlyph({ kind, side, width, scale }: { kind: Door['kind']; side: Door['side']; width?: number; scale: number }) {
  const panels = kind === 'single' ? 1 : kind === 'double' ? 2 : kind === 'triple' ? 3 : 4;
  const w = width ?? panels * 22 + 8;
  // 高度随宽度等比，保证门扇弧线是正圆弧
  const panelW = (w - 8) / panels;
  const h = Math.min(panelW, 34) + 16;
  const baseY = h - 15;
  const rotate = side === 'left' ? 90 : side === 'right' ? -90 : side === 'top' ? 180 : 0;
  return (
    <svg
      width={w * scale}
      height={h * scale}
      viewBox={`0 0 ${w} ${h}`}
      style={{ transform: `rotate(${rotate}deg)`, overflow: 'visible', display: 'block' }}
    >
      {/* 门洞（墙体开口） */}
      <line x1={0} y1={baseY} x2={4} y2={baseY} stroke="#292524" strokeWidth={3} />
      <line x1={w - 4} y1={baseY} x2={w} y2={baseY} stroke="#292524" strokeWidth={3} />
      {Array.from({ length: panels }).map((_, i) => {
        const x0 = 4 + i * panelW;
        const x1 = x0 + panelW;
        return (
          <g key={i}>
            <line x1={x0} y1={baseY} x2={x0} y2={baseY - panelW} stroke="#44403c" strokeWidth={2} />
            <path d={`M ${x0} ${baseY - panelW} A ${panelW} ${panelW} 0 0 1 ${x1} ${baseY}`} fill="none" stroke="#78716c" strokeWidth={1.2} strokeDasharray="3 2" />
          </g>
        );
      })}
    </svg>
  );
}

function DoorView({ door, zoom }: { door: Door; zoom: number }) {
  const { updateDoor, deleteDoor, moveDoor, resizeDoor, beginDrag, endDrag } = useStore();
  const drag = useRef<{ startX: number; startY: number; x: number; y: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startY: number; width: number } | null>(null);

  const handleMoveDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    // 先记录拖拽起点，指针捕获失败也不影响拖动
    drag.current = { startX: e.clientX, startY: e.clientY, x: door.x, y: door.y };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const handleMoveMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const snap = (v: number) => Math.round(v / 8) * 8;
    moveDoor(door.id, snap(drag.current.x + (e.clientX - drag.current.startX) / zoom), snap(drag.current.y + (e.clientY - drag.current.startY) / zoom));
  };
  const handleMoveUp = () => { if (drag.current) { endDrag(); drag.current = null; } };

  const panels = door.kind === 'single' ? 1 : door.kind === 'double' ? 2 : door.kind === 'triple' ? 3 : 4;
  const curWidth = door.width ?? panels * 22 + 8;

  const handleResizeDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    resizeRef.current = { startX: e.clientX, startY: e.clientY, width: curWidth };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const handleResizeMove = (e: React.PointerEvent) => {
    if (!resizeRef.current) return;
    const dx = (e.clientX - resizeRef.current.startX) / zoom;
    resizeDoor(door.id, resizeRef.current.width + dx * 2);
  };
  const handleResizeUp = () => { if (resizeRef.current) { endDrag(); resizeRef.current = null; } };

  return (
    <div className="group absolute -translate-x-1/2 -translate-y-1/2" style={{ left: door.x, top: door.y, zIndex: 5 }}>
      <div className="flex flex-col items-center">
        {/* 拖拽把手：按住可移动门 */}
        <div
          data-door-handle={door.id}
          data-edit-only
          onPointerDown={handleMoveDown}
          onPointerMove={handleMoveMove}
          onPointerUp={handleMoveUp}
          onPointerCancel={handleMoveUp}
          className="flex cursor-grab items-center gap-1 rounded-full border border-stone-700 bg-stone-800 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm active:cursor-grabbing"
          title="按住拖动移动门"
        >
          <Grip size={11} /> {door.label}
          <button type="button" className="ml-0.5 hidden text-white/60 hover:text-white group-hover:block"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); deleteDoor(door.id); }}><X size={11} /></button>
        </div>
        <div className="my-1 relative">
          <DoorGlyph kind={door.kind} side={door.side} width={door.width} scale={1} />
          {/* 缩放手柄：常显半透明，悬停高亮 */}
          <div
            data-door-resize={door.id}
            data-edit-only
            className="absolute -bottom-1 -right-1 flex h-4 w-4 cursor-nwse-resize items-center justify-center rounded-full border border-white bg-accent text-white opacity-60 shadow transition group-hover:opacity-100"
            title="拖动调整门大小"
            onPointerDown={handleResizeDown}
            onPointerMove={handleResizeMove}
            onPointerUp={handleResizeUp}
            onPointerCancel={handleResizeUp}
          >
            <Maximize2 size={8} />
          </div>
        </div>
      </div>
      <div data-edit-only className="absolute left-1/2 top-full z-10 flex -translate-x-1/2 gap-1 rounded border border-stone-200 bg-white p-1 opacity-0 shadow group-hover:opacity-100">
        <select value={door.kind} onChange={(e) => updateDoor(door.id, { kind: e.target.value as Door['kind'], width: undefined })}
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
  const [sel, setSel] = useState<{ type: 'zone' | 'decor'; id: string } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const zones = plan.zones ?? [];
  const decors = plan.decors ?? [];
  const stageSeats = plan.tables.filter((t) => t.shape === 'stage').reduce((n, t) => n + t.seats.length, 0);
  const totalSeats = plan.tables.reduce((n, t) => n + t.seats.length, 0);

  // 删除键移除选中的区域/素材
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const target = e.target as HTMLElement;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!sel) return;
      const st = useStore.getState();
      if (sel.type === 'zone') st.deleteZone(sel.id);
      else st.deleteDecor(sel.id);
      setSel(null);
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [sel]);

  // 适应画面：根据内容包围盒与可视区算缩放与平移
  const fitToContent = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const vw = wrap.clientWidth;
    const vh = wrap.clientHeight;
    if (!vw || !vh) return;
    // 内容包围盒（桌子含名牌外扩，分区/素材也计入，保证模板整体入镜）
    const PAD = 40;
    let minX = 0, minY = 0, maxX = project.canvas.w, maxY = project.canvas.h;
    const boxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
    plan.tables.forEach((t) => boxes.push({
      x1: t.x - t.w / 2 - 110, y1: t.y - t.h / 2 - 110,
      x2: t.x + t.w / 2 + 110, y2: t.y + t.h / 2 + 110,
    }));
    zones.forEach((z) => boxes.push({ x1: z.x, y1: z.y, x2: z.x + z.w, y2: z.y + z.h }));
    decors.forEach((d) => boxes.push({
      x1: d.x - d.w / 2 - 30, y1: d.y - d.h / 2 - 30,
      x2: d.x + d.w / 2 + 30, y2: d.y + d.h / 2 + 40,
    }));
    if (boxes.length) {
      minX = Math.min(...boxes.map((b) => b.x1));
      minY = Math.min(...boxes.map((b) => b.y1));
      maxX = Math.max(...boxes.map((b) => b.x2));
      maxY = Math.max(...boxes.map((b) => b.y2));
    }
    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(200, maxY - minY);
    // 下限 0.55：再小名牌文字就看不清了，宁可让用户平移查看
    const nextZoom = Math.min(1.15, Math.max(0.55, Math.min((vw - PAD * 2) / contentW, (vh - PAD * 2) / contentH)));
    useStore.getState().setZoom(nextZoom);
    setPan({ x: PAD - minX * nextZoom, y: PAD - minY * nextZoom });
  }, [plan, project.canvas.w, project.canvas.h]);

  // 桌子数量变化或画布尺寸变化时自动适应（导入名单/批量生成后）
  const layoutKey = `${plan.tables.length}-${zones.length}-${decors.length}-${project.canvas.w}-${project.canvas.h}-${plan.tables.map((t) => t.w).join(',')}`;
  const prevKeyRef = useRef(layoutKey);
  const [autoFit, setAutoFit] = useState(false);
  useEffect(() => {
    if (prevKeyRef.current !== layoutKey) {
      prevKeyRef.current = layoutKey;
      setAutoFit(true);
    }
  }, [layoutKey]);
  useEffect(() => {
    if (!autoFit) return;
    const id = setTimeout(() => { fitToContent(); setAutoFit(false); }, 30);
    return () => clearTimeout(id);
  }, [autoFit, fitToContent]);

  const handleCanvasPointerDown = useCallback((e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-table]')) return;
    if ((e.target as HTMLElement).closest('[data-zone]')) return;
    if ((e.target as HTMLElement).closest('[data-zone-tag]')) return;
    if ((e.target as HTMLElement).closest('[data-decor]')) return;
    if (placingDoor) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      useStore.getState().addDoor((e.clientX - rect.left - pan.x) / zoom, (e.clientY - rect.top - pan.y) / zoom, useStore.getState().doorKind);
      onDoorPlaced();
      return;
    }
    setSel(null);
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
    <div ref={wrapRef} className="relative flex h-full min-h-0 flex-1 flex-col bg-[#f4f2ed]">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-stone-200 bg-white px-4 text-xs text-stone-500">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-stone-700">{plan.name}</span>
          <span>
            {plan.tables.length} 桌 · {totalSeats} 座
            {stageSeats > 0 && <span className="ml-1 text-stone-400">（台上 {stageSeats} 座 / 台下 {totalSeats - stageSeats} 座）</span>}
            {' '}· 未就座 {project.people.length - seated.size} 人
          </span>
        </div>
        <div className="flex items-center gap-2">
          {placingDoor && <span className="rounded bg-accent px-2 py-0.5 font-medium text-white">点击画布放置门口</span>}
          <span>拖拽空白处平移 · 滚轮缩放</span>
        </div>
      </div>
        <div
          data-canvas
          onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.08 : -0.08;
          useStore.getState().setZoom(useStore.getState().zoom + delta);
        }}
        className={`relative min-h-0 flex-1 overflow-hidden ${showGrid ? 'canvas-grid' : ''} ${placingDoor ? 'cursor-crosshair' : 'cursor-grab'}`}
        style={{ background: plan.backgroundColor ?? THEME.canvasBg }}
      >
        <div
          ref={captureRef}
          data-capture
          className="absolute left-0 top-0 origin-top-left"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, width: project.canvas.w, height: project.canvas.h, background: plan.backgroundColor ?? THEME.canvasBg }}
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
          {/* 分区在最底层 */}
          {zones.map((zone) => (
            <ZoneBox
              key={zone.id} zone={zone} zoom={zoom}
              selected={sel?.type === 'zone' && sel.id === zone.id}
              onSelect={() => { setSel({ type: 'zone', id: zone.id }); selectTable(null); }}
            />
          ))}
          {decors.map((d) => (
            <DecorView
              key={d.id} decor={d} zoom={zoom}
              selected={sel?.type === 'decor' && sel.id === d.id}
              onSelect={() => { setSel({ type: 'decor', id: d.id }); selectTable(null); }}
            />
          ))}
          {plan.doors.map((door) => <DoorView key={door.id} door={door} zoom={zoom} />)}
          {plan.tables.map((table) => <TableView key={table.id} table={table} selected={selectedTableId === table.id} zoom={zoom} placingDoor={placingDoor} onDoorPlaced={onDoorPlaced} />)}
          {/* 名牌渲染在画布层，与桌子平级，使用世界坐标 */}
          {plan.tables.flatMap((table) => table.seats.map((seat) => (
            <SeatBadge key={seat.id} seat={seat} table={table}
              person={seat.personId ? peopleMap.get(seat.personId) : undefined}
              showName={showNames} onEdit={onEditPerson}
              onSetMain={(tid, sid) => useStore.getState().setMainSeat(tid, sid)} />
          )))}
          {/* 区域标签在桌子之上 */}
          {zones.map((zone) => (
            <ZoneTag
              key={`tag-${zone.id}`} zone={zone} zoom={zoom}
              selected={sel?.type === 'zone' && sel.id === zone.id}
              onSelect={() => { setSel({ type: 'zone', id: zone.id }); selectTable(null); }}
            />
          ))}
          {!plan.tables.length && !zones.length && !decors.length && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center text-stone-400">
              <div className="text-lg font-medium">画布还是空的</div>
              <div className="mt-1 text-sm">用「场景模板」一键生成，或从「素材库」拖入桌椅舞台</div>
            </div>
          )}
        </div>

        <div data-edit-only className="absolute bottom-4 left-4 flex flex-col gap-2" onPointerDown={(e) => e.stopPropagation()}>
          <div ref={setNodeRef} className={`rounded-lg border px-3 py-2 text-[11px] shadow-sm transition ${isOver ? 'border-accent bg-[#fdf0ea] text-accent' : 'border-stone-200 bg-white/90 text-stone-500'}`}>
            拖到此处 = 移回候场区
          </div>
          {selectedTableId && (
            <button type="button" onClick={() => clearTable(selectedTableId)} className="btn text-xs shadow-sm">清空选中桌子</button>
          )}
        </div>

        <div data-edit-only className="absolute bottom-4 right-4 flex items-center gap-1 rounded-lg border border-stone-200 bg-white/95 px-2 py-1 shadow-sm" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="btn btn-ghost h-6 w-6 p-0" title="缩小" onClick={() => useStore.getState().setZoom(useStore.getState().zoom - 0.1)}>−</button>
          <span className="w-10 text-center text-xs tabular-nums text-stone-600">{Math.round(zoom * 100)}%</span>
          <button type="button" className="btn btn-ghost h-6 w-6 p-0" title="放大" onClick={() => useStore.getState().setZoom(useStore.getState().zoom + 0.1)}>+</button>
          <button type="button" className="btn btn-ghost h-6 px-2 text-[11px]" onClick={() => { setPan({ x: 0, y: 0 }); useStore.getState().setZoom(1); }}>100%</button>
          <button type="button" className="btn btn-ghost h-6 px-2 text-[11px]" onClick={fitToContent} title="缩放至显示全部桌子">适应</button>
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
