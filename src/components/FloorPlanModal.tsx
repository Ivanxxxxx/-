import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, Wand2 } from 'lucide-react';
import type { DetectedTable } from '../lib/detect';
import { detectTables } from '../lib/detect';
import { makeSeats } from '../lib/geometry';
import { useStore } from '../store';
import { uid } from '../types';

export default function FloorPlanModal({ onClose }: { onClose: () => void }) {
  const { project, setFloorPlan, removeFloorPlan, commit, notify } = useStore();
  const plan = project.plans.find((p) => p.id === project.activePlanId)!;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dataUrl, setDataUrl] = useState<string>(plan.floorPlan?.dataUrl ?? '');
  const [imgSize, setImgSize] = useState({ w: plan.floorPlan?.width ?? 0, h: plan.floorPlan?.height ?? 0 });
  const [detected, setDetected] = useState<DetectedTable[] | null>(null);
  const [opacity, setOpacity] = useState(plan.floorPlan?.opacity ?? 0.45);
  const [makeTables, setMakeTables] = useState(true);
  const [seatsPerTable, setSeatsPerTable] = useState(8);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const result = await detectTables(file, project.canvas.w, project.canvas.h);
      setDataUrl(result.dataUrl);
      setImgSize({ w: result.imgW, h: result.imgH });
      setDetected(result.detected);
      if (!result.detected.length) notify('未识别到明显桌子轮廓，仍可上传作为背景手工摆放');
    } catch {
      notify('图片识别失败，请换一张更清晰的平面图');
    } finally {
      setBusy(false);
    }
  };

  const apply = () => {
    if (!dataUrl) return;
    // 图片铺满画布，保持原始比例
    const maxW = project.canvas.w;
    const maxH = project.canvas.h;
    const ratio = Math.min(maxW / imgSize.w, maxH / imgSize.h);
    const w = imgSize.w * ratio;
    const h = imgSize.h * ratio;
    setFloorPlan({
      dataUrl,
      width: imgSize.w, height: imgSize.h,
      x: (maxW - w) / 2, y: (maxH - h) / 2,
      w, h, opacity,
    });
    if (detected && detected.length && makeTables) {
      commit((draft) => {
        const p = draft.plans.find((x) => x.id === draft.activePlanId)!;
        p.tables = detected.map((item, i) => ({
          id: uid(), name: `第 ${i + 1} 桌`, shape: item.shape,
          x: item.x, y: item.y, w: item.w, h: item.h,
          rotation: 0, locked: false, zone: '',
          seats: [],
        }));
        p.tables.forEach((t) => {
          t.seats = makeSeats(t.shape, t.w, t.h, seatsPerTable);
        });
      });
      notify(`已识别 ${detected.length} 张桌子，请对照平面图微调`);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-stone-900/30 p-4" onMouseDown={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-stone-200 bg-white shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <h3 className="flex items-center gap-2 text-base font-semibold text-stone-900"><ImagePlus size={17} /> 上传场地平面图</h3>
          <button type="button" className="btn btn-ghost p-1" onClick={onClose}><span className="text-lg leading-none">×</span></button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div
            className="flex h-48 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-200 bg-stone-50 text-stone-400 transition hover:border-accent hover:bg-[#fdf6f2] hover:text-accent"
            onClick={() => fileRef.current?.click()}
          >
            {busy ? <Loader2 size={28} className="animate-spin" /> : <ImagePlus size={28} />}
            <span className="mt-2 text-sm">{busy ? '正在识别桌子轮廓…' : '点击选择平面图图片（PNG / JPG）'}</span>
            <span className="mt-1 text-[11px]">将自动识别圆形/矩形桌子并生成座位</span>
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />

          {dataUrl && (
            <>
              <div className="relative overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                <img src={dataUrl} alt="预览" className="max-h-56 w-full object-contain" style={{ opacity: 0.4 + opacity * 0.6 }} />
                {detected?.map((t, i) => (
                  <div key={i} className="pointer-events-none absolute rounded-full border-2 border-accent bg-accent/10"
                    style={{
                      left: `${(t.x / project.canvas.w) * 100}%`,
                      top: `${(t.y / project.canvas.h) * 100}%`,
                      width: `${(t.w / project.canvas.w) * 100}%`,
                      height: `${(t.h / project.canvas.h) * 100}%`,
                      transform: 'translate(-50%, -50%)',
                    }} />
                ))}
              </div>
              <div className="text-xs text-stone-500">
                {detected && detected.length > 0 ? (
                  <span className="font-medium text-accent">识别到 {detected.length} 张桌子（红框标记）</span>
                ) : (
                  <span>未识别到桌子，可作为背景图手工摆放</span>
                )}
              </div>
              <div>
                <label className="label">背景透明度：<span className="text-accent">{Math.round(opacity * 100)}%</span></label>
                <input type="range" min={0.1} max={1} step={0.05} value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))} className="w-full accent-[#d97757]" />
              </div>
              {detected && detected.length > 0 && (
                <div className="flex items-center gap-4 rounded-lg bg-stone-50 p-3">
                  <label className="flex items-center gap-2 text-xs text-stone-700">
                    <input type="checkbox" checked={makeTables} onChange={(e) => setMakeTables(e.target.checked)} /> 同时生成桌子
                  </label>
                  <label className="flex items-center gap-2 text-xs text-stone-700">
                    每桌座位
                    <input type="number" min={2} max={40} value={seatsPerTable}
                      onChange={(e) => setSeatsPerTable(Number(e.target.value))} className="input w-16 py-1" />
                  </label>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-stone-100 px-5 py-3">
          <button type="button" className="btn py-1.5 text-xs text-red-500" onClick={() => { removeFloorPlan(); onClose(); }}>
            <Trash2 size={13} /> 移除平面图
          </button>
          <div className="flex gap-2">
            <button type="button" className="btn" onClick={onClose}>取消</button>
            <button type="button" className="btn btn-primary" disabled={!dataUrl} onClick={apply}>
              <Wand2 size={13} /> 应用到画布
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
