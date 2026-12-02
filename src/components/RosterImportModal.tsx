import { useRef, useState } from 'react';
import { AlertTriangle, Check, ClipboardPaste, Upload, UploadCloud, Users, X } from 'lucide-react';
import { parseRosterText, readDocxText, toPeople, type ParsedRoster } from '../lib/rosterImport';
import { useStore } from '../store';

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-stone-900/30 p-4" onMouseDown={onClose}>
      <div className={`max-h-[88vh] w-full overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-md'}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-stone-900">{title}</h3>
          <button type="button" className="btn btn-ghost p-1" onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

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
      <div className="space-y-4">
        <div className="flex gap-2">
          <button type="button" className={`btn flex-1 py-2 text-xs ${mode === 'upload' ? 'btn-primary' : ''}`} onClick={() => setMode('upload')}><Upload size={13} /> 上传名单文件</button>
          <button type="button" className={`btn flex-1 py-2 text-xs ${mode === 'paste' ? 'btn-primary' : ''}`} onClick={() => setMode('paste')}><ClipboardPaste size={13} /> 粘贴名单文本</button>
        </div>

        {mode === 'upload' ? (
          <div
            className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition ${
              dragging ? 'border-accent bg-[#fdf0ea]' : 'border-stone-300 bg-stone-50 hover:border-accent'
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
            <UploadCloud size={30} className={`mx-auto mb-2 ${dragging ? 'text-accent' : 'text-stone-300'}`} />
            <div className="text-sm text-stone-600">
              {busy ? '解析中…' : dragging ? '松开鼠标即可导入' : '把 Word 名单拖到这里，或点击选择文件'}
            </div>
            <div className="mt-1 text-[11px] text-stone-400">支持 .docx / .txt / .csv，每行「姓名 + 职务（级别）」，用「N号桌（M人）」分桌</div>
            <input ref={fileRef} type="file" accept=".docx,.txt,.csv" className="hidden" onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        ) : (
          <textarea
            className="input h-48 w-full resize-none font-mono text-[11px] leading-relaxed"
            placeholder={'7日红树林厅晚餐名单\n1号桌（3人）\n张明远  董事长（正厅）\n李婉清\t总经理\n2号桌（2人）\n王建国  副市长（副厅）'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        )}

        {mode === 'paste' && (
          <button type="button" className="btn btn-primary w-full py-2 text-xs" disabled={!text.trim()} onClick={() => parse(text, '粘贴的名单')}>
            <Check size={13} /> 解析名单
          </button>
        )}

        {roster && (
          <div className="rounded-xl border border-stone-200 bg-[#fdfcf9] p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-xs font-semibold text-stone-700">
                <Users size={13} className="mr-1 inline" /> 预览：{fileName} · {roster.tables.length} 桌 {totalPeople} 人
              </div>
            </div>
            {roster.warnings.length > 0 && (
              <div className="mb-2 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-700">
                <AlertTriangle size={12} className="mr-1 inline" /> {roster.warnings.join('；')}
              </div>
            )}
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {roster.tables.map((t, i) => (
                <div key={i} className="rounded-lg border border-stone-200 bg-white p-2">
                  <div className="mb-1 text-[11px] font-semibold text-accent">{t.name} · {t.people.length} 人</div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                    {t.people.map((p, j) => (
                      <div key={j} className="truncate text-[10px] text-stone-600" title={p.title}>
                        <span className="font-medium text-stone-800">{p.name}</span>
                        <span className="ml-1 text-stone-400">[{p.rank}] {p.title.slice(0, 14)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-lg bg-stone-50 p-3 text-[11px] leading-relaxed text-stone-500">
          导入后自动：① 按名单桌数与人数建桌　② 名单顺序即排位顺序——第 1 人坐上首位(主位)，右手 2 号位、左手 3 号位，左右交替依次编号。原有桌子与人员会被替换。之后可右键任意名牌改设主位。
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="button" className="btn btn-primary" disabled={!roster?.tables.length} onClick={confirm}>
            <Check size={13} /> 生成并排位
          </button>
        </div>
      </div>
    </Modal>
  );
}
