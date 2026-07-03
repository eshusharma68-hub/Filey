import { Copy, ExternalLink } from "lucide-react";
import { api } from "../api/filey";

export default function DuplicatesPanel({ duplicates, onSelect }) {
  const exact = duplicates?.exact_groups || [];
  const sameName = duplicates?.same_name_groups || [];

  async function openOriginal(file, event) {
    event.stopPropagation();
    await api.openFile(file.id);
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Duplicate Files</h2>
        <span className="rounded-md bg-neon/15 px-3 py-1 text-sm font-semibold text-flare">{exact.length} exact groups</span>
      </div>

      {exact.length === 0 && sameName.length === 0 ? (
        <div className="glass flex min-h-[240px] items-center justify-center rounded-lg text-sm text-zinc-500">
          No duplicate files are currently indexed.
        </div>
      ) : null}

      <div className="space-y-4">
        {exact.map((group) => {
          const [original, ...copies] = group.files;
          return (
            <div key={group.sha256} className="glass rounded-lg p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-rose-200">
                <Copy className="h-4 w-4" />Exact duplicate group
              </div>
              {[original, ...copies].map((file, index) => (
                <button
                  key={file.path}
                  onClick={() => onSelect?.(file)}
                  className="mb-2 flex w-full items-center justify-between gap-3 rounded-md bg-black/40 p-3 text-left hover:bg-white/10"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{index === 0 ? "Original: " : "Copy: "}{file.name}</p>
                    <p className="truncate text-xs text-zinc-500">{file.path}</p>
                  </div>
                  <span onClick={(event) => openOriginal(file, event)} className="rounded-md bg-white/10 p-2 text-flare">
                    <ExternalLink className="h-4 w-4" />
                  </span>
                </button>
              ))}
            </div>
          );
        })}
      </div>

      {sameName.length ? (
        <div className="glass rounded-lg p-4">
          <h3 className="mb-3 font-semibold">Same Filename Groups</h3>
          <div className="space-y-3">
            {sameName.map((group) => (
              <div key={group.name} className="rounded-md bg-black/40 p-3">
                <p className="mb-2 text-sm font-semibold">{group.name}</p>
                <div className="space-y-1">
                  {group.files.map((file) => (
                    <button key={file.path} onClick={() => onSelect?.(file)} className="block w-full truncate rounded-md px-2 py-1 text-left text-xs text-zinc-400 hover:bg-white/10">
                      {file.path}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
