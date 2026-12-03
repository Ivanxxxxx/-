import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * 下拉浮层。
 * 工具条是 overflow-x-auto 的横向滚动容器，直接在里面绝对定位会被裁切，
 * 所以挂到 body 上用 fixed 定位，锚点取自触发按钮的矩形。
 * 另外统一做视口内限高 + 滚动，避免方案多的时候列表顶出屏幕点不到。
 */
export default function Popover({
  anchorEl, onClose, width = 224, scroll = false, children,
}: {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  width?: number;
  /** 内容超高时在浮层内滚动（方案列表等多条目菜单用） */
  scroll?: boolean;
  children: ReactNode;
}) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!anchorEl) return;
    const place = () => {
      const r = anchorEl.getBoundingClientRect();
      setPos({
        left: Math.max(8, Math.min(r.left, window.innerWidth - width - 12)),
        top: r.bottom + 6,
      });
    };
    place();
    // 窗口缩放或画布滚动时跟随锚点，避免浮层错位
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchorEl, width]);

  if (!pos) return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[90]" onMouseDown={onClose} />
      <div
        className={`pop-in fixed z-[95] rounded-xl border border-line bg-surface p-1 shadow-pop ${
          scroll ? 'overflow-y-auto overscroll-contain' : 'overflow-hidden'
        }`}
        style={{
          left: pos.left,
          top: pos.top,
          width,
          maxHeight: `calc(100vh - ${pos.top + 12}px)`,
        }}
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
