import React, { useEffect, useRef, useState } from 'react';
import type { InboxFileItem, ReportDetail } from '@shared/types';
import { api } from '@/lib/api';
import { formatBytes, formatShortDate } from '@/lib/constants';
import {
  CheckCircle2,
  ClipboardPaste,
  FileText,
  FolderInput,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';

interface Props {
  open: boolean;
  initialTab?: 'upload' | 'inbox' | 'paste';
  onClose: () => void;
  onIngested: (reports: ReportDetail[]) => void;
  onOpenReport: (id: string) => void;
}

export const IngestModal: React.FC<Props> = ({
  open,
  initialTab = 'upload',
  onClose,
  onIngested,
  onOpenReport,
}) => {
  const [tab, setTab] = useState<'upload' | 'inbox' | 'paste'>(initialTab);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState<
    Array<{ report: ReportDetail; usedHeuristic: boolean }>
  >([]);
  const [inboxFiles, setInboxFiles] = useState<InboxFileItem[]>([]);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [pasteHtml, setPasteHtml] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError('');
      setResults([]);
      api
        .listInbox()
        .then((res) => setInboxFiles(res.files))
        .catch(() => {});
    }
  }, [open, initialTab]);

  if (!open) return null;

  const handleFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setBusy(true);
    setBusyMessage(`正在解析并 AI 解剖 ${arr.length} 份研究报告（提取三维分类与原子素材卡）…`);
    setError('');
    try {
      const res = await api.ingestFiles(arr);
      if (res.errors.length > 0) {
        setError(res.errors.map((e) => `${e.fileName}: ${e.error}`).join('；'));
      }
      if (res.results.length > 0) {
        setResults(res.results);
        onIngested(res.results.map((r) => r.report));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入失败');
    } finally {
      setBusy(false);
      setBusyMessage('');
    }
  };

  const handleInboxIngest = async (fileName: string) => {
    setBusy(true);
    setBusyMessage(`正在从收件箱导入并解剖「${fileName}」…`);
    setError('');
    try {
      const res = await api.ingestInboxFile(fileName, true);
      setResults((prev) => [res, ...prev]);
      setInboxFiles((prev) => prev.filter((f) => f.fileName !== fileName));
      onIngested([res.report]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '收件箱导入失败');
    } finally {
      setBusy(false);
      setBusyMessage('');
    }
  };

  const handleInboxIngestAll = async () => {
    if (inboxFiles.length === 0) return;
    setBusy(true);
    setError('');
    const created: Array<{ report: ReportDetail; usedHeuristic: boolean }> = [];
    for (const f of inboxFiles) {
      setBusyMessage(`正在处理 (${created.length + 1}/${inboxFiles.length})：${f.fileName}…`);
      try {
        const res = await api.ingestInboxFile(f.fileName, true);
        created.push(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : `处理 ${f.fileName} 失败`);
      }
    }
    setBusy(false);
    setBusyMessage('');
    if (created.length > 0) {
      setResults(created);
      onIngested(created.map((c) => c.report));
      const latest = await api.listInbox();
      setInboxFiles(latest.files);
    }
  };

  const handlePasteSubmit = async () => {
    if (!pasteText.trim() && !pasteHtml.trim()) {
      setError('请先粘贴 Gemini Research 报告正文');
      return;
    }
    setBusy(true);
    setBusyMessage('正在清洗排版并执行 AI 自动解剖与原子拆卡…');
    setError('');
    try {
      const res = await api.ingestText({
        title: pasteTitle.trim() || undefined,
        text: pasteText,
        html: pasteHtml || undefined,
      });
      setResults([res]);
      setPasteTitle('');
      setPasteText('');
      setPasteHtml('');
      onIngested([res.report]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '粘贴入库失败');
    } finally {
      setBusy(false);
      setBusyMessage('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
      <div
        className="w-full max-w-2xl rounded-2xl border overflow-hidden"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-lg font-bold">导入 Gemini Deep Research 报告</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              入库即自动转换为本地标准 Markdown，并执行受控三维归档 + 原子素材拆卡
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="grid grid-cols-3 border-b text-xs font-medium"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
        >
          <button
            onClick={() => setTab('upload')}
            className="flex items-center justify-center gap-1.5 py-3 border-b-2 cursor-pointer"
            style={{
              borderBottomColor: tab === 'upload' ? 'var(--accent)' : 'transparent',
              color: tab === 'upload' ? 'var(--accent)' : 'var(--text-secondary)',
              background: tab === 'upload' ? 'var(--bg-surface)' : 'transparent',
            }}
          >
            <UploadCloud className="w-4 h-4" />
            拖入本地文档 (.docx/.md/.pdf)
          </button>
          <button
            onClick={() => setTab('inbox')}
            className="flex items-center justify-center gap-1.5 py-3 border-b-2 cursor-pointer"
            style={{
              borderBottomColor: tab === 'inbox' ? 'var(--accent)' : 'transparent',
              color: tab === 'inbox' ? 'var(--accent)' : 'var(--text-secondary)',
              background: tab === 'inbox' ? 'var(--bg-surface)' : 'transparent',
            }}
          >
            <FolderInput className="w-4 h-4" />
            收件箱 ({inboxFiles.length})
          </button>
          <button
            onClick={() => setTab('paste')}
            className="flex items-center justify-center gap-1.5 py-3 border-b-2 cursor-pointer"
            style={{
              borderBottomColor: tab === 'paste' ? 'var(--accent)' : 'transparent',
              color: tab === 'paste' ? 'var(--accent)' : 'var(--text-secondary)',
              background: tab === 'paste' ? 'var(--bg-surface)' : 'transparent',
            }}
          >
            <ClipboardPaste className="w-4 h-4" />
            直接粘贴正文
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[72vh] overflow-y-auto">
          {busy && (
            <div
              className="rounded-xl p-4 flex items-center gap-3 text-sm"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              <span>{busyMessage}</span>
            </div>
          )}

          {error && (
            <div
              className="rounded-xl p-3.5 text-xs border"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              {error}
            </div>
          )}

          {/* Success cards */}
          {results.length > 0 && (
            <div className="space-y-2.5">
              {results.map(({ report, usedHeuristic }) => (
                <div
                  key={report.id}
                  className="rounded-xl border p-4 flex items-start justify-between gap-3"
                  style={{
                    background: 'var(--pine-soft)',
                    borderColor: 'var(--pine)',
                  }}
                >
                  <div className="space-y-1">
                    <div
                      className="flex items-center gap-1.5 text-xs font-semibold"
                      style={{ color: 'var(--pine)' }}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      入库解剖完成 · 已归入「{report.domain}」· 析出 {report.atoms.length} 张原子素材卡
                    </div>
                    <div className="text-sm font-bold">{report.title}</div>
                    {usedHeuristic && (
                      <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        提示：当前尚未填写大模型 API Key，使用了本地规则快速解剖；填写 API Key 后可在报告页点击“AI 重新解剖”提炼更高精度素材。
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      onClose();
                      onOpenReport(report.id);
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
                    style={{ background: 'var(--pine)' }}
                  >
                    立即查看
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Tab 1: Upload */}
          {tab === 'upload' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition"
              style={{
                borderColor: dragOver ? 'var(--accent)' : 'var(--border-strong)',
                background: dragOver ? 'var(--accent-soft)' : 'var(--bg-canvas)',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".docx,.md,.markdown,.pdf,.html,.htm,.txt"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <UploadCloud
                className="w-10 h-10 mx-auto mb-3"
                style={{ color: 'var(--accent)' }}
              />
              <div className="text-sm font-semibold mb-1">
                拖拽 Google Docs 导出的文件到这里，或点击选择（支持多选批量入库）
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                完美支持 <span className="font-mono-code">.docx</span>（保留标题/表格/超链接）、
                <span className="font-mono-code">.md</span>、
                <span className="font-mono-code">.pdf</span>、
                <span className="font-mono-code">.html</span>、
                <span className="font-mono-code">.txt</span>
              </p>
            </div>
          )}

          {/* Tab 2: Inbox */}
          {tab === 'inbox' && (
            <div className="space-y-3">
              <div
                className="rounded-xl p-3.5 text-xs leading-relaxed"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                <strong>零阻力习惯推荐：</strong>在 Google Docs 点击「下载 → Microsoft Word (.docx)」时，直接把默认保存目录选为本项目的{' '}
                <code className="font-mono-code px-1.5 py-0.5 rounded bg-black/10">
                  vault/inbox/
                </code>{' '}
                文件夹，回到这里一键即可完成归档解剖！
              </div>

              {inboxFiles.length === 0 ? (
                <div
                  className="py-10 text-center text-xs rounded-xl border border-dashed"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  当前 <span className="font-mono-code">vault/inbox/</span> 中没有待处理的新文档。
                </div>
              ) : (
                <>
                  <div className="flex justify-end">
                    <button
                      disabled={busy}
                      onClick={handleInboxIngestAll}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      全部一键解剖入库 ({inboxFiles.length})
                    </button>
                  </div>
                  <div className="space-y-2">
                    {inboxFiles.map((f) => (
                      <div
                        key={f.fileName}
                        className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-canvas)',
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{f.fileName}</div>
                            <div className="text-[11px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
                              {formatBytes(f.size)} · {formatShortDate(f.modifiedAt)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            disabled={busy}
                            onClick={() => handleInboxIngest(f.fileName)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                            style={{ background: 'var(--accent)' }}
                          >
                            解剖入库
                          </button>
                          <button
                            disabled={busy}
                            onClick={async () => {
                              await api.deleteInboxFile(f.fileName);
                              setInboxFiles((prev) =>
                                prev.filter((item) => item.fileName !== f.fileName)
                              );
                            }}
                            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                            title="从收件箱移除"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Tab 3: Paste */}
          {tab === 'paste' && (
            <div className="space-y-3">
              <input
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="报告标题（可选，留空自动从正文首行或 AI 提取）"
                className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <textarea
                rows={10}
                value={pasteText}
                onChange={(e) => {
                  setPasteText(e.target.value);
                  setPasteHtml('');
                }}
                onPaste={(e) => {
                  const html = e.clipboardData.getData('text/html');
                  if (html) setPasteHtml(html);
                }}
                placeholder="在 Gemini Research 页面点“复制”后，直接在此 Ctrl+V 粘贴（自动识别表格、标题与引用链接）…"
                className="w-full p-3.5 rounded-xl border text-sm outline-none resize-y font-mono-code"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="flex justify-end">
                <button
                  disabled={busy || !pasteText.trim()}
                  onClick={handlePasteSubmit}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-white cursor-pointer disabled:opacity-45"
                  style={{ background: 'var(--accent)' }}
                >
                  <Sparkles className="w-4 h-4" />
                  解析并自动解剖入库
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
