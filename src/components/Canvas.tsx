import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { ArrowDownToLine, Grip, Lock, Maximize2, Minus, Palette, Plus, RotateCcw, RotateCw, SlidersHorizontal, Trash2, Unlock, X } from 'lucide-react';
import type { Decor, Door, Person, Seat, TableItem, Zone } from '../types';
import { DECOR_LABEL, ROLE_COLOR, TABLE_COLORS, ZONE_COLORS } from '../types';
import { seatOrderNumber, seatWorldPosition, tableBadgeScale, tableSeatSlot } from '../lib/geometry';
import { planBounds } from '../lib/bounds';
import { deriveTheme, mix, textOn, type ThemeTokens } from '../lib/theme';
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
  seat, table, person, showName, theme, onEdit, onSetMain,
}: {
  seat: Seat; table: TableItem; person?: Person; showName: boolean; theme: ThemeTokens;
  onEdit: (id: string) => void;
  onSetMain: (tableId: string, seatId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `seat:${table.id}:${seat.id}`,
    data: { tableId: table.id, seatId: seat.id },
  });
  const drag = useDraggable({
    id: `person:${person?.id ?? `empty:${seat.id}`}`,
    data: { type: 'seated', personId: person?.id, tableId: table.id, seatId: seat.id },
    disabled: !person,
  });
  const [hover, setHover] = useState(false);
  const { unassignPerson, selectPerson } = useStore();
  // 世界坐标跟随桌子旋转：桌子转，座位与名牌一起转（文字保持正立）
  const pos = seatWorldPosition(table, seat);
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
        className={`group relative block border leading-tight transition-all ${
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
              ? { background: theme.badgeBg, borderColor: theme.badgeBorder, color: theme.badgeText, boxShadow: `0 1px 3px rgba(0,0,0,${theme.isDark ? 0.3 : 0.14})` }
              : { background: theme.emptySeatBg, borderColor: theme.emptySeatBorder, color: theme.emptySeatText }),
        }}
      >
        {seat.role === 'host' && (
          <span
            className="absolute rounded-full border border-white"
            style={{ left: -3.5 * s, top: -3.5 * s, width: 9 * s, height: 9 * s, background: roleColor }}
          />
        )}
        {/* 文字用绝对定位居中：html2canvas 对 flex 居中支持不完整，导出时会偏移 */}
        <span
          style={{
            position: 'absolute', left: 3 * s, right: 3 * s, top: '50%',
            transform: 'translateY(-50%)', display: 'block', textAlign: 'center', lineHeight: 1.15,
          }}
        >
          {/* data-seat-label：截图导出时会被隐藏 */}
          {person && seat.etiquette && (
            <span
              data-seat-label
              style={{
                display: 'block', fontWeight: 600, fontSize: 9 * s, marginBottom: 2 * s,
                color: seat.role === 'host' ? roleColor : theme.badgeLabel,
              }}
            >
              {seat.etiquette}
            </span>
          )}
          <span
            style={{
              display: 'block', fontWeight: 600, fontSize: 11 * s,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              opacity: person ? 1 : 0.7,
            }}
          >
            {person ? (showName ? person.name : seat.etiquette || person.name) : seatOrderNumber(seat)}
          </span>
        </span>
        {seat.role === 'host' && (
          <span
            className="absolute rounded-full"
            style={{ left: 4 * s, right: 4 * s, bottom: 0, height: 2 * s, background: roleColor }}
          />
        )}
      </button>
      {hover && person && (
        <div className="seat-tooltip pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-50 w-52 -translate-x-1/2 rounded-xl border border-line bg-white p-3 text-left shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">{person.name}</span>
            <span className="chip" style={{ color: roleColor, background: `${roleColor}18` }}>{seat.etiquette || '未排位'}</span>
          </div>
          <div className="mt-1.5 space-y-1 text-xs text-ink-soft">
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
  table, selected, zoom, pan, placingDoor, onDoorPlaced, theme, alignXs, alignYs, onGuides,
}: {
  table: TableItem; selected: boolean; zoom: number; pan: { x: number; y: number };
  placingDoor: boolean; onDoorPlaced: () => void; theme: ThemeTokens;
  alignXs: number[]; alignYs: number[];
  onGuides: (g: { xs: number[]; ys: number[] } | null) => void;
}) {
  const { beginDrag, moveTable, endDrag, selectTable } = useStore();
  const drag = useRef<DragState | null>(null);

  const isStage = table.shape === 'stage';
  const isTheater = table.shape === 'theater';

  const handlePointerDown = (e: React.PointerEvent) => {
    if (placingDoor) {
      const rect = (e.currentTarget.closest('[data-canvas]') as HTMLElement)?.getBoundingClientRect();
      if (rect) {
        // 与画布空白处放置保持一致：减掉缩放与平移
        useStore.getState().addDoor(
          (e.clientX - rect.left - pan.x) / zoom,
          (e.clientY - rect.top - pan.y) / zoom,
          useStore.getState().doorKind,
        );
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
    let nx = drag.current.tableX + dx;
    let ny = drag.current.tableY + dy;

    // 对齐吸附：阈值 6 屏幕像素，命中后吸附到基准线（其他桌中心 / 分区边线 / 画布中线）
    const snapDist = 6 / zoom;
    const hitX = alignXs.find((v) => Math.abs(nx - v) <= snapDist);
    const hitY = alignYs.find((v) => Math.abs(ny - v) <= snapDist);
    if (hitX !== undefined) nx = hitX;
    if (hitY !== undefined) ny = hitY;

    // 未吸附时按 8px 网格走，命中基准线时保留精确对齐值
    const grid = (v: number) => Math.round(v / 8) * 8;
    moveTable(drag.current.id, hitX !== undefined ? Math.round(nx) : grid(nx), hitY !== undefined ? Math.round(ny) : grid(ny));
    onGuides({ xs: hitX !== undefined ? [hitX] : [], ys: hitY !== undefined ? [hitY] : [] });
  };
  const handlePointerUp = () => {
    if (drag.current) { endDrag(); drag.current = null; onGuides(null); }
  };

  const shapeStyle: React.CSSProperties = table.shape === 'round'
    ? { borderRadius: '50%' }
    : { borderRadius: isStage ? '10px' : isTheater ? '8px' : '14px' };

  // 自定义颜色优先；自定义色自动推导底面与描边，支持任意取色
  const palette = table.color ? TABLE_COLORS.find((c) => c.top === table.color) : undefined;
  const top = palette?.top ?? table.color ?? (isStage ? '#f7ecd6' : theme.tableTop);
  const bottom = palette?.bottom ?? (table.color ? mix(table.color, '#000000', 0.1) : isStage ? '#e8d3ad' : theme.tableBottom);
  const border = palette?.border ?? (table.color ? mix(table.color, '#000000', 0.3) : theme.tableBorder);
  const nameColor = table.color ? textOn(top) : theme.tableText;
  const subColor = table.color ? `${textOn(top)}99` : theme.tableSubText;

  let background: string;
  if (isStage) {
    background = `linear-gradient(180deg, #3c332b 0px, #5d4d3d 26px, ${top} 26px, ${bottom} 100%)`;
  } else if (isTheater) {
    const line = theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(120,113,108,0.10)';
    background = `repeating-linear-gradient(0deg, ${line} 0 1px, transparent 1px 84px), linear-gradient(145deg, ${top}, ${bottom})`;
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
        className={`relative flex items-center justify-center border-2 ${
          selected ? 'shadow-[0_0_0_3px_rgba(217,119,87,0.5)]' : ''
        } ${table.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
        style={{
          ...shapeStyle,
          width: table.w, height: table.h,
          // 选中态只用阴影表示：导出时阴影会被清掉，成品图不会残留选中框
          borderColor: border,
          background,
          boxShadow: theme.isDark ? '0 4px 14px rgba(0,0,0,0.34)' : '0 2px 8px rgba(28,25,23,0.14)',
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
            <div className="pointer-events-none absolute inset-x-6 bottom-[3px] h-[3px] rounded-full bg-white/40" />
            <span
              className="pointer-events-none absolute left-3 top-[7px] whitespace-nowrap rounded px-1.5 py-[1px] text-[10px] font-semibold tracking-[0.18em]"
              style={{ background: 'rgba(255,255,255,0.66)', color: '#3f362c' }}
            >
              {table.name}
            </span>
            <span className="pointer-events-none absolute right-3 top-[8px] text-[9px] tracking-[0.2em] text-white/50">STAGE</span>
          </>
        )}
        {isTheater && (
          <span className="pointer-events-none absolute bottom-1 left-2 whitespace-nowrap text-[10px] font-semibold tracking-wider" style={{ color: subColor }}>
            {table.name}
          </span>
        )}
        {!isStage && !isTheater && (
          // 桌子旋转时桌名保持正立，避免歪着头看
          <div className="pointer-events-none flex flex-col items-center text-center" style={{ transform: `rotate(${-table.rotation}deg)` }}>
            <span className="whitespace-nowrap text-sm font-semibold tracking-tight" style={{ color: nameColor }}>{table.name}</span>
            <span className="whitespace-nowrap text-[10px]" style={{ color: subColor }}>{table.seats.length} 座</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** 缩放手柄：渲染在名牌之上（世界坐标），旋转后仍贴在桌子右下角，不会被名牌挡住 */
function TableResizeHandle({ table, zoom }: { table: TableItem; zoom: number }) {
  const { resizeTable, beginDrag, endDrag } = useStore();
  const ref = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const rad = (table.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // 沿对角线再外扩 10px，避开角落的名牌
  const outX = Math.cos(Math.PI / 4) * 10;
  const outY = Math.sin(Math.PI / 4) * 10;
  const cx = table.x + (table.w / 2 + outX) * cos - (table.h / 2 + outY) * sin;
  const cy = table.y + (table.w / 2 + outX) * sin + (table.h / 2 + outY) * cos;

  const onDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    ref.current = { x: e.clientX, y: e.clientY, w: table.w, h: table.h };
    beginDrag();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
  };
  const onMove = (e: React.PointerEvent) => {
    if (!ref.current) return;
    const dx = (e.clientX - ref.current.x) / zoom;
    const dy = (e.clientY - ref.current.y) / zoom;
    // 把屏幕位移投影到桌子自身的坐标轴上，旋转后拖拽方向依然正确
    const localX = dx * cos + dy * sin;
    const localY = -dx * sin + dy * cos;
    if (table.shape === 'round') {
      const d = ref.current.w + (localX + localY);
      resizeTable(table.id, d, d);
    } else {
      resizeTable(table.id, ref.current.w + localX * 2, ref.current.h + localY * 2);
    }
  };
  const onUp = () => { if (ref.current) { endDrag(); ref.current = null; } };

  return (
    <div
      data-resize-handle={table.id}
      data-edit-only
      title="拖动调整桌子大小（名牌会同步缩放）"
      className="absolute z-30 flex h-6 w-6 cursor-nwse-resize items-center justify-center rounded-full border-2 border-white bg-accent text-white shadow-md"
      style={{ left: cx, top: cy, transform: 'translate(-50%, -50%)' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <Maximize2 size={11} />
    </div>
  );
}

/** 选中桌子的浮动工具条：脱离名牌层级，永不被遮挡 */
function TableInspector({ table, theme }: { table: TableItem; theme: ThemeTokens }) {
  const { updateTable, setTableColor, setTableSeats, rotateTable, deleteTable, clearTable, notify } = useStore();
  const [customOpen, setCustomOpen] = useState(false);

  return (
    <div
      data-edit-only
      data-table-inspector
      className="absolute bottom-[54px] left-1/2 z-40 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-[13px] border border-line bg-surface/95 px-2 py-[6px] backdrop-blur"
      style={{ boxShadow: 'var(--shadow-lg)' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* 桌名 + 座位数 */}
      <div className="flex shrink-0 items-center gap-1.5 border-r border-line pr-2">
        <span
          className="h-3 w-3 shrink-0 rounded-full"
          style={{ background: table.color ?? theme.tableTop, border: `1px solid ${theme.tableBorder}` }}
        />
        <input
          value={table.name}
          onChange={(e) => updateTable(table.id, { name: e.target.value })}
          className="w-24 rounded-[6px] border border-transparent bg-transparent px-1 py-0.5 text-[12px] font-semibold text-ink outline-none hover:border-line focus:border-accent"
          title="桌子名称"
        />
        <div className="flex items-center rounded-[8px] border border-line bg-surface-2" title="座位数（改动后桌子按人数自动缩放）">
          <button type="button" className="flex h-6 w-5 items-center justify-center rounded-l text-ink-soft hover:bg-[#efece4]"
            onClick={() => setTableSeats(table.id, Math.max(2, table.seats.length - 1))}><Minus size={11} /></button>
          <span className="w-8 text-center text-[11px] font-medium tabular-nums text-ink">{table.seats.length}座</span>
          <button type="button" className="flex h-6 w-5 items-center justify-center rounded-r text-ink-soft hover:bg-[#efece4]"
            onClick={() => setTableSeats(table.id, Math.min(60, table.seats.length + 1))}><Plus size={11} /></button>
        </div>
      </div>

      {/* 桌色 */}
      <div className="flex shrink-0 items-center gap-1 border-r border-line pr-2">
        <Palette size={12} className="mr-0.5 text-ink-mute" />
        <button
          type="button"
          title="跟随背景（默认）"
          onClick={() => setTableColor(table.id, undefined)}
          className={`h-[18px] w-[18px] rounded-full border ${!table.color ? 'ring-2 ring-accent ring-offset-1' : 'border-line-strong'}`}
          style={{ background: theme.tableTop }}
        />
        {TABLE_COLORS.map((c) => (
          <button
            key={c.name}
            type="button"
            title={c.name}
            onClick={() => setTableColor(table.id, c.top === theme.tableTop ? undefined : c.top)}
            className={`h-[18px] w-[18px] rounded-full border ${table.color === c.top ? 'ring-2 ring-accent ring-offset-1' : 'border-line-strong'}`}
            style={{ background: c.top }}
          />
        ))}
        <button
          type="button"
          title="自定义颜色"
          onClick={() => setCustomOpen((v) => !v)}
          className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-dashed border-ink-mute text-[10px] leading-none text-ink-soft hover:border-accent hover:text-accent"
        >+</button>
        {customOpen && (
          <input
            type="color"
            value={table.color ?? theme.tableTop}
            onChange={(e) => setTableColor(table.id, e.target.value)}
            className="h-6 w-7 cursor-pointer rounded border border-line bg-white p-0"
            title="任意取色"
          />
        )}
      </div>

      {/* 旋转 */}
      <div className="flex shrink-0 items-center rounded-[8px] border border-line bg-surface-2" title="旋转桌子（名牌与座位一起转）">
        <button type="button" title="逆时针旋转 15°" className="flex h-6 w-6 items-center justify-center rounded-l text-ink-soft hover:bg-[#efece4]" onClick={() => rotateTable(table.id, -15)}><RotateCcw size={12} /></button>
        <span className="w-9 text-center text-[10px] font-medium tabular-nums text-ink-soft">{table.rotation}°</span>
        <button type="button" title="顺时针旋转 15°" className="flex h-6 w-6 items-center justify-center rounded-r text-ink-soft hover:bg-[#efece4]" onClick={() => rotateTable(table.id, 15)}><RotateCw size={12} /></button>
      </div>

      {/* 操作 */}
      <div className="flex shrink-0 items-center gap-0.5">
        <button type="button" className="btn btn-ghost h-6 w-6 p-0" title={table.locked ? '解锁位置' : '锁定位置'}
          onClick={() => updateTable(table.id, { locked: !table.locked })}>
          {table.locked ? <Lock size={12} /> : <Unlock size={12} />}
        </button>
        <button type="button" className="btn btn-ghost h-6 px-1.5 text-[11px]"
          onClick={() => { clearTable(table.id); notify(`已清空「${table.name}」的座位`); }}>清座</button>
        <button type="button" className="btn btn-ghost h-6 w-6 p-0 text-red-500 hover:text-red-600" title="删除桌子"
          onClick={() => deleteTable(table.id)}><Trash2 size={12} /></button>
      </div>
    </div>
  );
}

/** 区域：虚线色块（在最底层），标签单独渲染在上层，避免被桌子盖住 */
function ZoneBox({ zone, zoom, selected, theme, onSelect }: { zone: Zone; zoom: number; selected: boolean; theme: ThemeTokens; onSelect: () => void }) {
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
      className="pointer-events-none absolute border-2 border-dashed"
      style={{
        left: zone.x, top: zone.y, width: zone.w, height: zone.h,
        borderRadius: 14,
        background: `${zone.color}${theme.zoneAlpha}`,
        borderColor: selected ? zone.color : `${zone.color}66`,
        zIndex: 1,
      }}
    >
      {selected && (
        <div
          data-zone-handle
          data-edit-only
          className="pointer-events-auto absolute -bottom-1.5 -right-1.5 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-full border border-white bg-accent text-white shadow"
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
        <div data-edit-only className="flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-1 shadow ring-1 ring-line" onPointerDown={(e) => e.stopPropagation()}>
          {ZONE_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.name}
              onClick={() => updateZone(zone.id, { color: c.value })}
              className={`h-3.5 w-3.5 rounded-full border border-white/70 ${zone.color === c.value ? 'ring-2 ring-line-strong' : ''}`}
              style={{ background: c.value }}
            />
          ))}
          <button
            type="button"
            title="删除区域"
            onClick={() => deleteZone(zone.id)}
            className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full text-ink-mute hover:text-red-500"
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
        <div className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-white/70 px-1 text-[10px] text-ink-soft">
          {decor.label}
        </div>
      )}
      {selected && (
        <>
          <div
            data-edit-only
            className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-white text-red-500 shadow ring-1 ring-line"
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
function DoorGlyph({ kind, side, width, scale, theme }: {
  kind: Door['kind']; side: Door['side']; width?: number; scale: number; theme: ThemeTokens;
}) {
  // 深色场地下门用浅色线条，否则黑线看不见
  const wall = theme.isDark ? '#efe8da' : '#292524';
  const leaf = theme.isDark ? '#d6cec0' : '#44403c';
  const arc = theme.isDark ? 'rgba(239,232,218,0.72)' : '#78716c';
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
      <line x1={0} y1={baseY} x2={4} y2={baseY} stroke={wall} strokeWidth={3} />
      <line x1={w - 4} y1={baseY} x2={w} y2={baseY} stroke={wall} strokeWidth={3} />
      {Array.from({ length: panels }).map((_, i) => {
        const x0 = 4 + i * panelW;
        const x1 = x0 + panelW;
        return (
          <g key={i}>
            <line x1={x0} y1={baseY} x2={x0} y2={baseY - panelW} stroke={leaf} strokeWidth={2} />
            <path d={`M ${x0} ${baseY - panelW} A ${panelW} ${panelW} 0 0 1 ${x1} ${baseY}`} fill="none" stroke={arc} strokeWidth={1.2} strokeDasharray="3 2" />
          </g>
        );
      })}
    </svg>
  );
}

function DoorView({ door, zoom, theme }: { door: Door; zoom: number; theme: ThemeTokens }) {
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
          onPointerDown={handleMoveDown}
          onPointerMove={handleMoveMove}
          onPointerUp={handleMoveUp}
          onPointerCancel={handleMoveUp}
          className={`flex cursor-grab items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm active:cursor-grabbing ${
            theme.isDark ? 'border-white/30 bg-white/90 text-ink' : 'border-ink bg-ink text-white'
          }`}
          title="按住拖动移动门"
        >
          <Grip size={11} data-edit-only /> {door.label}
          <button type="button" data-edit-only className={`ml-0.5 hidden group-hover:block ${theme.isDark ? 'text-ink-mute hover:text-ink' : 'text-white/60 hover:text-white'}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); deleteDoor(door.id); }}><X size={11} /></button>
        </div>
        <div className="my-1 relative">
          <DoorGlyph kind={door.kind} side={door.side} width={door.width} scale={1} theme={theme} />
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
      <div data-edit-only className="absolute left-1/2 top-full z-10 flex -translate-x-1/2 gap-1 rounded border border-line bg-white p-1 opacity-0 shadow group-hover:opacity-100">
        <select value={door.kind} onChange={(e) => updateDoor(door.id, { kind: e.target.value as Door['kind'], width: undefined })}
          onClick={(e) => e.stopPropagation()} className="rounded border border-line px-1 text-[10px]">
          <option value="single">单开门</option><option value="double">双开门</option>
          <option value="triple">三开门</option><option value="four">四开门</option>
        </select>
        <select value={door.side} onChange={(e) => updateDoor(door.id, { side: e.target.value as Door['side'] })}
          onClick={(e) => e.stopPropagation()} className="rounded border border-line px-1 text-[10px]">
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
  const theme = useMemo(() => deriveTheme(plan.backgroundColor), [plan.backgroundColor]);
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
  const selectedTable = plan.tables.find((t) => t.id === selectedTableId);

  // 拖动对齐用的基准线候选：画布中线 + 其他桌中心 + 分区边线/中线
  const [guides, setGuides] = useState<{ xs: number[]; ys: number[] }>({ xs: [], ys: [] });
  const alignXs = useMemo(() => {
    const set = new Set<number>([Math.round(project.canvas.w / 2)]);
    plan.tables.forEach((t) => set.add(Math.round(t.x)));
    (plan.zones ?? []).forEach((z) => {
      set.add(Math.round(z.x));
      set.add(Math.round(z.x + z.w / 2));
      set.add(Math.round(z.x + z.w));
    });
    return [...set];
  }, [plan.tables, plan.zones, project.canvas.w]);
  const alignYs = useMemo(() => {
    const set = new Set<number>([Math.round(project.canvas.h / 2)]);
    plan.tables.forEach((t) => set.add(Math.round(t.y)));
    (plan.zones ?? []).forEach((z) => {
      set.add(Math.round(z.y));
      set.add(Math.round(z.y + z.h / 2));
      set.add(Math.round(z.y + z.h));
    });
    return [...set];
  }, [plan.tables, plan.zones, project.canvas.h]);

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

  // 适应画面：与导出共用同一套包围盒算法，保证「适应后看到的就是导出的」
  // 返回 false 表示容器还没量出尺寸（老浏览器/字体加载晚一帧），调用方需要重试
  const fitToContent = useCallback((): boolean => {
    const wrap = wrapRef.current;
    if (!wrap) return false;
    const vw = wrap.clientWidth;
    const vh = wrap.clientHeight;
    if (!vw || !vh) return false;
    const PAD = 40;
    const b = planBounds(plan, project.canvas, { pad: 0 });
    const contentW = Math.max(200, b.maxX - b.minX);
    const contentH = Math.max(200, b.maxY - b.minY);
    // 下限 0.55：再小名牌文字就看不清了，宁可让用户平移查看
    const nextZoom = Math.min(1.15, Math.max(0.55, Math.min((vw - PAD * 2) / contentW, (vh - PAD * 2) / contentH)));
    if (!Number.isFinite(nextZoom) || nextZoom <= 0) return false;
    useStore.getState().setZoom(nextZoom);
    const nx = PAD - b.minX * nextZoom;
    const ny = PAD - b.minY * nextZoom;
    setPan({ x: Number.isFinite(nx) ? nx : PAD, y: Number.isFinite(ny) ? ny : PAD });
    return true;
  }, [plan, project.canvas]);

  // 首次量到容器尺寸时补一次自适应：老浏览器 100dvh 失效或字体晚到，挂载时宽高可能是 0，
  // 若不补这一步，桌子会停在世界坐标 pan=0/zoom=1，直接跑到可视区外（表现为「看不到桌子」）
  const fittedRef = useRef(false);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const tryFit = () => {
      if (fittedRef.current) return;
      if (fitToContent()) fittedRef.current = true;
    };
    tryFit();
    if (fittedRef.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => tryFit());
    ro.observe(wrap);
    // 兜底轮询：个别老内核 ResizeObserver 在隐藏容器上不触发
    let n = 0;
    const timer = setInterval(() => {
      tryFit();
      if (fittedRef.current || ++n > 30) clearInterval(timer);
    }, 200);
    return () => { ro.disconnect(); clearInterval(timer); };
  }, [fitToContent]);

  // 桌子数量变化或画布尺寸变化时自动适应（导入名单/批量生成后）
  const layoutKey = `${plan.tables.length}-${zones.length}-${decors.length}-${project.canvas.w}-${project.canvas.h}`;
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
    // 尺寸没量到时重试，不要像原来那样直接把 autoFit 关掉导致再也不自适应
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const run = () => {
      if (fitToContent()) { setAutoFit(false); return; }
      if (++tries > 12) { setAutoFit(false); return; }
      timer = setTimeout(run, 120);
    };
    timer = setTimeout(run, 30);
    return () => clearTimeout(timer);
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
    <div ref={wrapRef} className="relative flex h-full min-h-[280px] flex-1 flex-col bg-[#efece4]">
      <div className="flex h-[42px] shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[12px] font-semibold tracking-tight text-ink">{plan.name}</span>
          <span className="h-3 w-px bg-line" />
          <span className="stat shrink-0"><b className="tabular-nums">{plan.tables.length}</b> 桌</span>
          <span className="stat shrink-0"><b className="tabular-nums">{totalSeats}</b> 座</span>
          {stageSeats > 0 && (
            <span className="chip shrink-0">
              台上 <b className="font-semibold text-ink-soft">{stageSeats}</b> · 台下 {totalSeats - stageSeats}
            </span>
          )}
          <span className="stat shrink-0 text-ink-mute">未就座 <b className="tabular-nums">{project.people.length - seated.size}</b></span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {placingDoor && (
            <span className="rounded-full bg-accent px-2.5 py-[3px] text-[10.5px] font-medium text-white">点击画布放置门口</span>
          )}
          <span className="hidden text-[10.5px] text-ink-mute lg:inline">拖拽空白处平移 · 滚轮缩放 · 右键名牌设主位</span>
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
        className={`relative min-h-0 flex-1 overflow-hidden ${placingDoor ? 'cursor-crosshair' : 'cursor-grab'}`}
        style={{ background: theme.canvasBg }}
      >
        <div
          ref={captureRef}
          data-capture
          className="absolute left-0 top-0 origin-top-left"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            width: project.canvas.w, height: project.canvas.h,
            background: theme.canvasBg,
            // 网格画在内容层，导出/截图也一致；颜色跟随主题
            backgroundImage: showGrid ? `radial-gradient(${theme.gridLine} 1px, transparent 1px)` : undefined,
            backgroundSize: showGrid ? '24px 24px' : undefined,
          }}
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
              key={zone.id} zone={zone} zoom={zoom} theme={theme}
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
          {plan.doors.map((door) => <DoorView key={door.id} door={door} zoom={zoom} theme={theme} />)}
          {plan.tables.map((table) => (
            <TableView
              key={table.id} table={table} selected={selectedTableId === table.id}
              zoom={zoom} pan={pan} placingDoor={placingDoor} onDoorPlaced={onDoorPlaced} theme={theme}
              alignXs={alignXs} alignYs={alignYs} onGuides={(g) => setGuides(g ?? { xs: [], ys: [] })}
            />
          ))}
          {/* 拖动基准线：只在拖动时出现，导出时隐藏 */}
          {guides.xs.map((v) => (
            <div key={`gx-${v}`} data-edit-only className="pointer-events-none absolute top-0 z-[45]"
              style={{ left: v, width: 1, height: project.canvas.h, background: '#c2623f', opacity: 0.9 }} />
          ))}
          {guides.ys.map((v) => (
            <div key={`gy-${v}`} data-edit-only className="pointer-events-none absolute left-0 z-[45]"
              style={{ top: v, height: 1, width: project.canvas.w, background: '#c2623f', opacity: 0.9 }} />
          ))}
          {/* 名牌渲染在画布层，与桌子平级，使用世界坐标 */}
          {plan.tables.flatMap((table) => table.seats.map((seat) => (
            <SeatBadge key={seat.id} seat={seat} table={table} theme={theme}
              person={seat.personId ? peopleMap.get(seat.personId) : undefined}
              showName={showNames} onEdit={onEditPerson}
              onSetMain={(tid, sid) => useStore.getState().setMainSeat(tid, sid)} />
          )))}
          {/* 缩放手柄在最上层，任何时候都点得到 */}
          {selectedTable && !selectedTable.locked && <TableResizeHandle table={selectedTable} zoom={zoom} />}
          {/* 区域标签在桌子之上 */}
          {zones.map((zone) => (
            <ZoneTag
              key={`tag-${zone.id}`} zone={zone} zoom={zoom}
              selected={sel?.type === 'zone' && sel.id === zone.id}
              onSelect={() => { setSel({ type: 'zone', id: zone.id }); selectTable(null); }}
            />
          ))}
          {!plan.tables.length && !zones.length && !decors.length && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center text-ink-mute">
              <div className="text-lg font-medium">画布还是空的</div>
              <div className="mt-1 text-sm">用「场景模板」一键生成，或从「素材库」拖入桌椅舞台</div>
            </div>
          )}
        </div>

        <div data-edit-only className="absolute bottom-3.5 left-3.5 flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
          <div
            ref={setNodeRef}
            className={`flex items-center gap-1.5 rounded-[10px] border border-dashed px-2.5 py-1.5 text-[10.5px] font-medium transition ${
              isOver ? 'border-accent bg-accent-soft text-accent' : 'border-line-strong bg-surface/85 text-ink-mute backdrop-blur'
            }`}
          >
            <ArrowDownToLine size={12} /> 拖到此处移回候场区
          </div>
          {selectedTableId && (
            <button type="button" onClick={() => clearTable(selectedTableId)} className="btn h-7 text-[11px]">清空该桌座位</button>
          )}
        </div>

        {/* 选中桌子的工具条：在画布层之上，不会被名牌盖住 */}
        {selectedTable && <TableInspector table={selectedTable} theme={theme} />}

        <div data-edit-only className="dock absolute bottom-3.5 right-3.5" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon h-7 w-7" title="缩小" onClick={() => useStore.getState().setZoom(useStore.getState().zoom - 0.1)}><Minus size={13} /></button>
          <span className="w-11 text-center text-[11px] font-medium tabular-nums text-ink-soft">{Math.round(zoom * 100)}%</span>
          <button type="button" className="btn-icon h-7 w-7" title="放大" onClick={() => useStore.getState().setZoom(useStore.getState().zoom + 0.1)}><Plus size={13} /></button>
          <span className="mx-0.5 h-4 w-px bg-line" />
          <button type="button" className="rounded-md px-1.5 py-1 text-[11px] font-medium text-ink-soft transition hover:bg-[#efece4] hover:text-ink" onClick={() => { setPan({ x: 0, y: 0 }); useStore.getState().setZoom(1); }}>100%</button>
          <button type="button" className="rounded-md px-1.5 py-1 text-[11px] font-medium text-ink-soft transition hover:bg-[#efece4] hover:text-ink" onClick={fitToContent} title="缩放至显示全部内容">适应</button>
          <button type="button" title="显示设置" className={`rounded-md px-1.5 py-1 text-[11px] font-medium transition ${panelOpen ? 'bg-[#efece4] text-ink' : 'text-ink-soft hover:bg-[#efece4] hover:text-ink'}`} onClick={() => setPanelOpen((v) => !v)}>
            <SlidersHorizontal size={12} />
          </button>
        </div>
        {panelOpen && (
          <div className="pop-in absolute bottom-14 right-3.5 w-44 rounded-xl border border-line bg-surface p-3 text-[11px] shadow-pop" onPointerDown={(e) => e.stopPropagation()}>
            <label className="flex cursor-pointer items-center gap-2 text-ink-soft">
              <input type="checkbox" className="accent-[#c2623f]" checked={showGrid} onChange={() => useStore.getState().toggleGrid()} /> 显示网格
            </label>
            <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-ink-soft">
              <input type="checkbox" className="accent-[#c2623f]" checked={showNames} onChange={() => useStore.getState().toggleNames()} /> 名牌显示姓名
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
