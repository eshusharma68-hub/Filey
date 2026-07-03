import { Download, FileText, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api, previewUrl } from "../api/filey";

function formatSize(size = 0) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FilePreviewModal({ file, onClose, onUpdated }) {
  const [detail, setDetail] = useState(file);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file?.id) return;
    setDetail(file);
    setError("");
    api.file(file.id).then((data) => setDetail(data.file)).catch((err) => setError(err.message));
  }, [file]);

  if (!file) return null;

  const active = detail || file;
  const isPdf = active.extension === ".pdf" || active.mime_type === "application/pdf";
  const isTextLike = [".txt", ".md", ".csv", ".py", ".js", ".jsx", ".ts", ".tsx", ".json", ".docx"].includes(active.extension);
  const summary = active.summary_bullets || [];

  async function generateSummary() {
    setBusy(true);
    setError("");
    try {
      const data = await api.summary(active.id);
      setDetail(data.file);
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function openOriginal() {
    try {
      await api.openFile(active.id);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="glass grid max-h-[92vh] w-full max-w-6xl overflow-hidden rounded-lg md:grid-cols-[1fr_340px]">
        <section className="min-h-[420px] overflow-auto bg-black/40">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-black/70 p-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{active.name}</p>
              <p className="text-xs uppercase tracking-[0.14em] text-zinc-500">{active.document_type || active.category || "Local file"}</p>
            </div>
            <button onClick={onClose} className="rounded-md bg-white/10 p-2 hover:bg-white/15" aria-label="Close preview">
              <X className="h-5 w-5" />
            </button>
          </div>

          {active.is_image ? (
            <div className="flex min-h-[560px] items-center justify-center p-4">
              <img src={previewUrl(active.id)} alt={active.name} className="max-h-[74vh] max-w-full rounded-md object-contain" />
            </div>
          ) : isPdf ? (
            <iframe title={active.name} src={previewUrl(active.id)} className="h-[76vh] w-full border-0" />
          ) : isTextLike ? (
            <pre className="min-h-[560px] whitespace-pre-wrap break-words p-5 text-sm leading-6 text-zinc-200">
              {active.extracted_text || active.preview || "No text preview is available for this file."}
            </pre>
          ) : (
            <div className="flex min-h-[560px] flex-col items-center justify-center gap-3 text-zinc-500">
              <FileText className="h-12 w-12" />
              <p>No inline preview is available for this format.</p>
            </div>
          )}
        </section>

        <aside className="space-y-5 overflow-auto border-l border-white/10 p-5">
          <div className="flex gap-2">
            <button onClick={openOriginal} className="flex-1 rounded-md bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/15">
              <Download className="mr-2 inline h-4 w-4" />Open
            </button>
            <button onClick={generateSummary} disabled={busy} className="flex-1 rounded-md bg-neon px-3 py-2 text-sm font-semibold text-white shadow-glow">
              {busy ? <Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 inline h-4 w-4" />}
              Summary
            </button>
          </div>

          {error ? <div className="rounded-md border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</div> : null}

          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Metadata</p>
            <div className="rounded-lg bg-black/40 p-3 text-sm text-zinc-300">
              <p>Category: <span className="text-zinc-100">{active.category || "Unsorted"}</span></p>
              <p>Size: <span className="text-zinc-100">{formatSize(active.size)}</span></p>
              <p>Type: <span className="text-zinc-100">{active.mime_type || active.extension}</span></p>
              {active.metadata?.modified ? <p>Modified: <span className="text-zinc-100">{active.metadata.modified}</span></p> : null}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Summary</p>
            {summary.length ? (
              <ul className="space-y-2 text-sm text-zinc-300">
                {summary.map((item, index) => <li key={`${item}-${index}`} className="rounded-md bg-black/40 p-3">{item}</li>)}
              </ul>
            ) : (
              <p className="rounded-md bg-black/40 p-3 text-sm text-zinc-500">Generate a summary to cache key points for this file.</p>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Keywords</p>
            <div className="flex flex-wrap gap-2">
              {(active.keywords_list || []).slice(0, 12).map((keyword) => (
                <span key={keyword} className="rounded-md bg-neon/15 px-2 py-1 text-xs font-semibold text-flare">{keyword}</span>
              ))}
              {(active.keywords_list || []).length === 0 ? <span className="text-sm text-zinc-500">No keywords cached yet.</span> : null}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
