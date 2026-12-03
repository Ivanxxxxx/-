import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Trash2, Upload, X } from 'lucide-react';
import type { DecorKind, TableShape } from '../types';
import DecorGlyph from './DecorGlyph';
import { useStore } from '../store';

type Cat = 'table' | 'stage' | 'zone' | 'decor' | 'mine';

interface Asset {
  key: string;
  name: string;
  cat: Cat;
  shape?: TableShape;
  seats?: number;
  w?: number;
  h?: number;
  kind?: DecorKind;
  color?: string;
  zoneColor?: string;
}

interface SavedAsset {
  id: string;
  name: string;
  dataUrl: string;
  w: number;
  h: number;
}

const LIB_KEY = 'banquet-my-assets-v1';
const MAX_SAVED = 24;

const CAT_LABEL: Record<Cat, string> = {
  table: '桌椅',
  stage: '舞台',
  zone: '区域',
  decor: '装饰',
  mine: '我的上传',
};

function loadLibrary(): SavedAsset[] {
  try {
    const raw = localStorage.getItem(LIB_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as SavedAsset[];
    return Array.isArray(list) ? list.filter((x) => x?.dataUrl) : [];
  } catch {
    return [];
  }
}

/** 压缩上传图片，避免 localStorage 被撑爆 */
async function compressImage(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  const raw = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error('读取失败'));
    fr.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('图片解析失败'));
    el.src = raw;
  });
  const max = 380;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  if (scale === 1) return { dataUrl: raw, width, height };
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d');
  if (!ctx) return { dataUrl: raw, width: img.width, height: img.height };
  ctx.drawImage(img, 0, 0, width, height);
  return { dataUrl: cv.toDataURL('image/png'), width, height };
}

const ASSETS: Asset[] = [
  // 桌椅
  { key: 't6', name: '圆桌 · 6 人', cat: 'table', shape: 'round', seats: 6 },
  { key: 't8', name: '圆桌 · 8 人', cat: 'table', shape: 'round', seats: 8 },
  { key: 't10', name: '圆桌 · 10 人', cat: 'table', shape: 'round', seats: 10 },
  { key: 't12', name: '圆桌 · 12 人', cat: 'table', shape: 'round', seats: 12 },
  { key: 't16', name: '圆桌 · 16 人', cat: 'table', shape: 'round', seats: 16 },
  { key: 't20', name: '圆桌 · 20 人', cat: 'table', shape: 'round', seats: 20 },
  { key: 'l8', name: '长桌宴 · 8 人', cat: 'table', shape: 'rect', seats: 8 },
  { key: 'l12', name: '长桌宴 · 12 人', cat: 'table', shape: 'rect', seats: 12 },
  { key: 'l16', name: '长桌宴 · 16 人', cat: 'table', shape: 'rect', seats: 16 },
  { key: 'l24', name: '长桌宴 · 24 人', cat: 'table', shape: 'rect', seats: 24 },
  { key: 'l32', name: '长桌宴 · 32 人', cat: 'table', shape: 'rect', seats: 32 },
  { key: 'm10', name: '会议长桌 · 10 人', cat: 'table', shape: 'rect', seats: 10 },
  { key: 'm16', name: '会议长桌 · 16 人', cat: 'table', shape: 'rect', seats: 16 },
  { key: 'm20', name: '会议长桌 · 20 人', cat: 'table', shape: 'rect', seats: 20 },
  { key: 'r8', name: '圆桌会议 · 8 人', cat: 'table', shape: 'round', seats: 8 },
  { key: 'r12', name: '圆桌会议 · 12 人', cat: 'table', shape: 'round', seats: 12 },
  { key: 'h24', name: '剧院式 · 24 席', cat: 'table', shape: 'theater', seats: 24 },
  { key: 'h40', name: '剧院式 · 40 席', cat: 'table', shape: 'theater', seats: 40, w: 820, h: 380 },
  { key: 'h60', name: '剧院式 · 60 席', cat: 'table', shape: 'theater', seats: 60, w: 900, h: 460 },

  // 舞台 / 主席台
  { key: 's5', name: '舞台 · 5 座', cat: 'stage', shape: 'stage', seats: 5, w: 780, h: 230 },
  { key: 's9', name: '舞台 · 9 座（标准）', cat: 'stage', shape: 'stage', seats: 9, w: 1000, h: 260 },
  { key: 's13', name: '舞台 · 13 座', cat: 'stage', shape: 'stage', seats: 13, w: 1200, h: 270 },
  { key: 's21', name: '大舞台 · 21 座', cat: 'stage', shape: 'stage', seats: 21, w: 1400, h: 320 },
  { key: 'd-podium', name: '讲台', cat: 'stage', kind: 'podium' },
  { key: 'd-screen', name: 'LED 主屏', cat: 'stage', kind: 'screen', w: 520, h: 56 },
  { key: 'd-screen2', name: 'LED 侧屏', cat: 'stage', kind: 'screen', w: 220, h: 46 },
  { key: 'd-backdrop', name: '舞台背景幕', cat: 'stage', kind: 'backdrop', w: 600, h: 90 },

  // 区域
  { key: 'z-vip', name: '主宾区', cat: 'zone', zoneColor: '#c1604a', w: 520, h: 360 },
  { key: 'z-vip2', name: '贵宾区', cat: 'zone', zoneColor: '#b8892f', w: 520, h: 360 },
  { key: 'z-aud', name: '观众区', cat: 'zone', zoneColor: '#4b7aa8', w: 780, h: 560 },
  { key: 'z-media', name: '媒体区', cat: 'zone', zoneColor: '#6b7280', w: 240, h: 520 },
  { key: 'z-sign', name: '签到区', cat: 'zone', zoneColor: '#5b8261', w: 280, h: 320 },
  { key: 'z-buffet', name: '自助餐区', cat: 'zone', zoneColor: '#a98a63', w: 460, h: 280 },
  { key: 'z-dance', name: '舞池', cat: 'zone', zoneColor: '#7c6ba3', w: 380, h: 300 },
  { key: 'z-aisle', name: '通道', cat: 'zone', zoneColor: '#8b8378', w: 160, h: 640 },
  { key: 'z-photo', name: '合影区', cat: 'zone', zoneColor: '#b8892f', w: 320, h: 240 },

  // 装饰
  { key: 'd-column', name: '罗马立柱', cat: 'decor', kind: 'column' },
  { key: 'd-column2', name: '立柱 · 金色', cat: 'decor', kind: 'column', color: '#c8a86b' },
  { key: 'd-plant', name: '绿植', cat: 'decor', kind: 'plant' },
  { key: 'd-plant2', name: '绿植 · 大', cat: 'decor', kind: 'plant', w: 84, h: 84 },
  { key: 'd-buffet', name: '自助餐台', cat: 'decor', kind: 'buffet' },
  { key: 'd-buffet2', name: '甜品台', cat: 'decor', kind: 'buffet', w: 160, h: 90 },
  { key: 'd-dance', name: '舞池地贴', cat: 'decor', kind: 'dance' },
  { key: 'd-sign', name: '指示牌', cat: 'decor', kind: 'sign' },
  { key: 'd-sofa', name: '沙发', cat: 'decor', kind: 'sofa' },
  { key: 'd-cake', name: '香槟塔', cat: 'decor', kind: 'cake' },
];

/** 桌椅缩略图 */
function TablePreview({ shape, seats = 8 }: { shape: TableShape; seats?: number }) {
  const dot = (cx: number, cy: number, i: number) => <circle key={i} cx={cx} cy={cy} r={2.1} fill="#b0aea5" />;
  if (shape === 'round') {
    const n = Math.min(seats, 12);
    return (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <circle cx="32" cy="32" r="16" fill="#fdfcf9" stroke="#a8a29e" strokeWidth="1.4" />
        {Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          return dot(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22, i);
        })}
      </svg>
    );
  }
  if (shape === 'theater') {
    return (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect x="7" y="10" width="50" height="44" rx="4" fill="#fdfcf9" stroke="#a8a29e" strokeWidth="1.4" />
        {Array.from({ length: 24 }, (_, i) => dot(13 + (i % 8) * 6, 17 + Math.floor(i / 8) * 11, i))}
      </svg>
    );
  }
  if (shape === 'stage') {
    return (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect x="5" y="16" width="54" height="32" rx="4" fill="#f7ecd6" stroke="#b99660" strokeWidth="1.4" />
        <rect x="5" y="16" width="54" height="5" rx="2" fill="#6f5c48" />
        {Array.from({ length: Math.min(seats, 9) }, (_, i) => dot(13 + i * 4.8, 39, i))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <rect x="9" y="23" width="46" height="18" rx="5" fill="#fdfcf9" stroke="#a8a29e" strokeWidth="1.4" />
      {[0, 1, 2, 3, 4].map((i) => dot(16 + i * 8, 17, i))}
      {[0, 1, 2, 3, 4].map((i) => dot(16 + i * 8, 47, 100 + i))}
      {dot(5, 32, 200)}
      {dot(59, 32, 201)}
    </svg>
  );
}

function AssetThumb({ asset }: { asset: Asset & { dataUrl?: string } }) {
  if (asset.cat === 'zone') {
    return (
      <div className="h-full w-full rounded-md border-2 border-dashed" style={{ borderColor: asset.zoneColor, background: `${asset.zoneColor}1f` }} />
    );
  }
  if (asset.cat === 'decor' || asset.cat === 'stage') {
    if (asset.kind) {
      return <DecorGlyph decor={{ id: 'preview', kind: asset.kind, x: 0, y: 0, w: 1, h: 1, rotation: 0, color: asset.color, dataUrl: asset.dataUrl, label: asset.name }} />;
    }
  }
  if (asset.dataUrl) {
    return <img src={asset.dataUrl} alt={asset.name} className="h-full w-full object-contain" />;
  }
  return <TablePreview shape={asset.shape ?? 'round'} seats={asset.seats} />;
}

export default function AssetLibrary({ onClose }: { onClose: () => void }) {
  const { addTableOfShape, addZone, addDecor, notify } = useStore();
  const [cat, setCat] = useState<Cat>('table');
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState<SavedAsset[]>(loadLibrary);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { localStorage.setItem(LIB_KEY, JSON.stringify(saved)); } catch { /* 容量不足时静默 */ }
  }, [saved]);

  const list = useMemo(() => {
    const src = q.trim()
      ? ASSETS.filter((a) => a.name.includes(q.trim()))
      : ASSETS.filter((a) => a.cat === cat);
    return src;
  }, [cat, q]);

  const mineShown = q.trim() ? saved.filter((s) => s.name.includes(q.trim())) : saved;

  const place = (asset: Asset) => {
    if (asset.cat === 'zone') {
      addZone({ label: asset.name, color: asset.zoneColor, w: asset.w, h: asset.h });
      return;
    }
    if (asset.shape) {
      addTableOfShape(asset.shape, asset.seats ?? 10, asset.w, asset.h);
      return;
    }
    if (asset.kind) {
      addDecor({ kind: asset.kind, w: asset.w, h: asset.h, label: asset.name, color: asset.color });
    }
  };

  const placeSaved = (item: SavedAsset) => {
    addDecor({ kind: 'custom', w: item.w, h: item.h, dataUrl: item.dataUrl, label: item.name });
  };

  const handleUpload = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return notify('请选择图片文件');
    try {
      if (saved.length >= MAX_SAVED) return notify(`素材库最多保存 ${MAX_SAVED} 张，请先删除旧素材`);
      const { dataUrl, width, height } = await compressImage(file);
      const w = 130;
      const h = Math.max(40, Math.round((w * height) / Math.max(1, width)));
      const item: SavedAsset = {
        id: Math.random().toString(36).slice(2, 10),
        name: file.name.replace(/\.[^.]+$/, ''),
        dataUrl, w, h,
      };
      setSaved((prev) => [item, ...prev]);
      addDecor({ kind: 'custom', w, h, dataUrl, label: item.name });
      notify('已上传并放到画布，下次可从这里直接取用');
    } catch {
      notify('图片处理失败，请换一张试试');
    }
  };

  return (
    <aside className="z-20 flex w-[336px] shrink-0 flex-col border-l border-line bg-surface">
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-line px-3.5">
        <div>
          <div className="text-[13px] font-semibold tracking-tight text-ink">素材库</div>
          <div className="mt-[2px] text-[10px] text-ink-mute">桌椅 / 舞台 / 区域 / 装饰 · 点击放入画布</div>
        </div>
        <button type="button" className="btn-icon" onClick={onClose} title="关闭素材库"><X size={15} /></button>
      </div>

      <div className="px-3 pt-3">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-mute" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索素材，如 圆桌 / 舞台 / 观众区"
            className="input py-1.5 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="seg mx-3 my-2 flex">
        {(Object.keys(CAT_LABEL) as Cat[]).map((c) => (
          <button
            key={c}
            type="button"
            data-on={cat === c && !q}
            className="flex-1 px-1"
            onClick={() => { setCat(c); setQ(''); }}
          >
            {CAT_LABEL[c]}
            {c === 'mine' && saved.length > 0 && <span className="ml-0.5 text-[9px] opacity-60">{saved.length}</span>}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {cat === 'mine' && !q && (
          <div className="mb-2">
            <button type="button" className="btn w-full border-dashed" onClick={() => fileRef.current?.click()}>
              <Upload size={13} /> 上传桌椅 / 舞台图片
            </button>
            <p className="mt-1.5 text-[10px] leading-relaxed text-ink-mute">
              支持 PNG 透明底家具图 / 场地平面图，上传后自动压缩并长期保存在本机，可反复取用。
            </p>
          </div>
        )}

        {cat === 'table' && (
          <p className="mb-2 rounded-[9px] border border-line bg-surface-2 px-2.5 py-2 text-[10px] leading-relaxed text-ink-mute">
            场景里已有桌子？再点素材会在画布中央新增一张，可拖动摆放。长桌宴主位在桌首，两侧宾客右手 2 号、左手 3 号交替。
          </p>
        )}
        {cat === 'stage' && (
          <p className="mb-2 rounded-[9px] border border-line bg-surface-2 px-2.5 py-2 text-[10px] leading-relaxed text-ink-mute">
            主席台座位：1 号位居中，2 号位在其右手侧，依次向外；舞台上的座位也算入「台上」人数。
          </p>
        )}
        {cat === 'zone' && (
          <p className="mb-2 rounded-[9px] border border-line bg-surface-2 px-2.5 py-2 text-[10px] leading-relaxed text-ink-mute">
            区域块可拖动、右下角缩放，双击标签改名，选中后可换色。适合大会堂分区、媒体区、签到区。
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          {list.map((asset) => (
            <button
              key={asset.key}
              type="button"
              onClick={() => place(asset)}
              className="group flex flex-col items-center rounded-[11px] border border-line bg-surface p-2 text-center transition-all duration-150 hover:-translate-y-[1px] hover:border-accent/50 hover:bg-accent-soft/30"
              style={{ boxShadow: 'var(--shadow-sm)' }}
              title={`点击添加：${asset.name}`}
            >
              <div className="flex h-12 w-full items-center justify-center">
                <AssetThumb asset={asset} />
              </div>
              <div className="mt-1.5 line-clamp-2 text-[11px] font-medium leading-tight text-ink-soft group-hover:text-ink">{asset.name}</div>
              <div className="text-[9px] text-ink-mute">
                {asset.cat === 'zone' ? '区域' : asset.shape === 'stage' ? '台上排位' : asset.shape ? `${asset.seats ?? ''} 座` : '装饰'}
              </div>
            </button>
          ))}

          {mineShown.map((item) => (
            <div key={item.id} className="group relative">
              <button
                type="button"
                onClick={() => placeSaved(item)}
                className="flex w-full flex-col items-center rounded-[11px] border border-line bg-surface p-2 text-center transition-all hover:-translate-y-[1px] hover:border-accent/50 hover:bg-accent-soft/30"
                title={`点击添加：${item.name}`}
              >
                <div className="flex h-12 w-full items-center justify-center">
                  <img src={item.dataUrl} alt={item.name} className="max-h-12 max-w-full object-contain" />
                </div>
                <div className="mt-1.5 line-clamp-2 text-[11px] font-medium leading-tight text-ink-soft">{item.name}</div>
                <div className="text-[9px] text-ink-mute">自定义图片</div>
              </button>
              <button
                type="button"
                title="从素材库删除"
                onClick={() => setSaved((prev) => prev.filter((x) => x.id !== item.id))}
                className="absolute right-0.5 top-0.5 hidden h-5 w-5 items-center justify-center rounded-full bg-white/90 text-ink-mute shadow ring-1 ring-line hover:text-red-500 group-hover:flex"
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>

        {cat === 'mine' && !q && saved.length === 0 && (
          <p className="mt-3 text-center text-[11px] text-ink-mute">还没有上传过素材</p>
        )}
        {q && list.length === 0 && mineShown.length === 0 && (
          <p className="mt-6 text-center text-[11px] text-ink-mute">没有找到「{q}」相关素材</p>
        )}
      </div>

      <div className="border-t border-line px-3.5 py-2 text-[10px] leading-relaxed text-ink-mute">
        共 {ASSETS.length + saved.length} 件素材 · 放入后可拖动、右下角缩放、Delete 删除
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { handleUpload(e.target.files?.[0]); e.target.value = ''; }} />
    </aside>
  );
}
