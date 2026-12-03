import { useRef, useState } from 'react';
import { AlertTriangle, Check, ClipboardPaste, FileText, Upload, UploadCloud, Users } from 'lucide-react';
import { parseRosterText, readDocxText, toPeople, type ParsedRoster } from '../lib/rosterImport';
import { useStore } from '../store';
import { Modal } from './Modals';

export default function RosterImportModal({ onClose }: { onClose: () => void }) {
  const { importRosterPlan, notify } = useStore();
  const [mode, setMode] = useState<'upload' | 'paste'>('upload');
  const [text, setText] = useState('');
  const [roster, setRoster] = useState<ParsedRoster | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const parse = async (raw: string, name: string) => {
    try {
      const r = parseRosterText(raw);
      setRoster(r);
      setFileName(name);
      if (!r.tables.length) notify('未识别到桌子分组，请确认名单格式');
    } catch {
      notify('名单解析失败');
    }
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.docx')) {
        await parse(await readDocxText(file), file.name);
      } else if (lower.endsWith('.txt') || lower.endsWith('.csv')) {
        await parse(await file.text(), file.name);
      } else {
        notify('请上传 .docx / .txt 文件');
      }
    } catch {
      notify('文件读取失败，请确认是有效的 Word 文档');
    } finally {
      setBusy(false);
    }
  };

  const totalPeople = roster?.tables.reduce((n, t) => n + t.people.length, 0) ?? 0;

  const confirm = () => {
    if (!roster || !roster.tables.length) return notify('没有可导入的桌子');
    const people = toPeople(roster);
    importRosterPlan(roster, people);
    notify(`已按名单生成 ${roster.tables.length} 桌并完成排位`);
    onClose();
  };

  return (
    <Modal title="按名单生成桌子并排位" onClose={onClose} wide>
      <div className="space-y-3.5">
        <div className="seg w-full">
          <button type="button" className="flex-1 justify-center" data-on={mode === 'upload'} onClick={() => setMode('upload')}>
            <span className="inline-flex items-center gap-1"><Upload size={12} /> 上传名单文件</span>
          </button>
          <button type="button" className="flex-1 justify-center" data-on={mode === 'paste'} onClick={() => setMode('paste')}>
            <span className="inline-flex items-center gap-1"><ClipboardPaste size={12} /> 粘贴名单文本</span>
          </button>
        </div>

        {mode === 'upload' ? (
          <div
            className={`cursor-pointer rounded-[12px] border-2 border-dashed px-6 py-9 text-center transition-all duration-150 ${
              dragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface-2 hover:border-accent hover:bg-accent-soft/40'
            }`}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragging(true); }}
            onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setDragging(true); }}
            onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setDragging(false); }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
          >
            <UploadCloud size={28} strokeWidth={1.6} className={`mx-auto mb-2.5 transition-colors ${dragging ? 'text-accent' : 'text-ink-mute'}`} />
            <div className="text-[13px] font-medium text-ink">
              {busy ? '解析中…' : dragging ? '松开鼠标即可导入' : '把 Word 名单拖到这里，或点击选择文件'}
            </div>
            <div className="mx-auto mt-1.5 max-w-sm text-[11px] leading-relaxed text-ink-mute">
              支持 .docx / .txt / .csv；每行「姓名 + 职务（级别）」，用「N号桌（M人）」分桌
            </div>
            <input ref={fileRef} type="file" accept=".docx,.txt,.csv" className="hidden" onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        ) : (
          <div>
            <textarea
              className="input h-44 w-full resize-none py-2 font-mono text-[11px] leading-relaxed"
              placeholder={'7日红树林厅晚餐名单\n1号桌（3人）\n张明远  董事长（正厅）\n李婉清\t总经理\n2号桌（2人）\n王建国  副市长（副厅）'}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="button" className="btn btn-primary mt-2 w-full" disabled={!text.trim()} onClick={() => parse(text, '粘贴的名单')}>
              <Check size={13} /> 解析名单
            </button>
          </div>
        )}

        {roster && (
          <div className="rounded-[12px] border border-line bg-surface-2 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-[12px] font-semibold text-ink">
                <FileText size={13} className="shrink-0 text-accent" />
                <span className="truncate">{fileName}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className="chip">{roster.tables.length} 桌</span>
                <span className="chip"><Users size={9} /> {totalPeople} 人</span>
              </div>
            </div>
            {roster.warnings.length > 0 && (
              <div className="mb-2 flex items-start gap-1.5 rounded-[8px] border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] leading-snug text-amber-800">
                <AlertTriangle size={12} className="mt-[1px] shrink-0" />
                <span>{roster.warnings.join('；')}</span>
              </div>
            )}
            <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {roster.tables.map((t, i) => (
                <div key={i} className="rounded-[9px] border border-line bg-surface p-2">
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                    {t.name}
                    <span className="text-ink-mute">· {t.people.length} 人</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                    {t.people.map((p, j) => (
                      <div key={j} className="flex truncate text-[10.5px] text-ink-soft" title={p.title}>
                        <span className="font-medium text-ink">{p.name}</span>
                        <span className="ml-1 truncate text-ink-mute">[{p.rank}] {p.title.slice(0, 14)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-[10px] border border-line bg-[#f7f5ee] px-3 py-2.5 text-[11px] leading-relaxed text-ink-soft">
          导入后自动：① 按名单桌数与人数建桌　② 名单顺序即排位顺序——第 1 人坐上首位（主位），右手 2 号位、左手 3 号位，左右交替依次编号。原有桌子与人员会被替换，之后可右键任意名牌改设主位。
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="button" className="btn btn-primary" disabled={!roster?.tables.length} onClick={confirm}>
            <Check size={13} /> 生成并排位
          </button>
        </div>
      </div>
    </Modal>
  );
}
