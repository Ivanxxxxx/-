import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * 下拉浮层。
 * 工具条是 overflow-x-auto 的横向滚动容器，直接在里面绝对定位会被裁切，
 * 所以挂到 body 上用 fixed 定位，锚点取自触发按钮的矩形。
 */
export default function Popover({
  anchorEl, onClose, width = 224, children,
}: {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  width?: number;
  children: ReactNode;
}) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!anchorEl) return;
    const r = anchorEl.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(r.left, window.innerWidth - width - 12)),
      top: r.bottom + 6,
    });
  }, [anchorEl, width]);

  if (!pos) return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[90]" onMouseDown={onClose} />
      <div
        className="pop-in fixed z-[95] overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-pop"
        style={{ left: pos.left, top: pos.top, width }}
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
