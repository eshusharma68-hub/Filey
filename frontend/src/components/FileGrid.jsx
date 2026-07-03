import { Copy, FileText, Image as ImageIcon } from "lucide-react";
import { motion } from "framer-motion";
import { previewUrl } from "../api/filey";

export default function FileGrid({ files, query, onSelect, duplicateIds = new Set() }) {
  const visible = files.filter((file) => {
    if (!query) return true;
    return `${file.name} ${file.category} ${file.preview} ${file.document_type} ${file.keywords}`.toLowerCase().includes(query.toLowerCase());
  });

  return (
    <section className="min-h-[460px]">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Local File Index</h2>
        <span className="rounded-md bg-neon/15 px-3 py-1 text-sm font-semibold text-flare">
          {visible.length} / {files.length} items
        </span>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {visible.map((file, index) => (
          <motion.article
            key={file.path}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.025 }}
            className="glass group cursor-pointer overflow-hidden rounded-lg transition hover:border-flare/60"
            onClick={() => onSelect?.(file)}
          >
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-white/[0.03]">
              {file.is_image ? (
                <img src={previewUrl(file.id)} alt={file.name} className="h-full w-full object-cover" />
              ) : (
                <FileText className="h-11 w-11 text-zinc-500" />
              )}
              <div className="absolute right-2 top-2 rounded-md bg-black/70 p-1.5 text-flare opacity-0 transition group-hover:opacity-100">
                {file.is_image ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
              </div>
              {duplicateIds.has(file.id) ? (
                <div className="absolute left-2 top-2 rounded-md bg-rose-500/20 px-2 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-rose-200">
                  <Copy className="mr-1 inline h-3 w-3" />Duplicate
                </div>
              ) : null}
            </div>
            <div className="space-y-1 p-3">
              <p className="truncate text-sm font-semibold text-zinc-100">{file.name}</p>
              <p className="truncate text-xs uppercase tracking-[0.14em] text-zinc-500">{file.category || "Unsorted"}</p>
              <p className="truncate text-xs text-zinc-500">{file.document_type || file.extension || "Local file"}</p>
            </div>
          </motion.article>
        ))}
      </div>
      {visible.length === 0 ? (
        <div className="glass flex min-h-[220px] items-center justify-center rounded-lg text-sm text-zinc-500">
          No indexed files match this view.
        </div>
      ) : null}
    </section>
  );
}
