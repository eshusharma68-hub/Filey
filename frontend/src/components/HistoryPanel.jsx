import { CheckCircle2 } from "lucide-react";

export default function HistoryPanel({ operations }) {
  return (
    <aside className="glass rounded-lg p-5">
      <h2 className="mb-4 text-lg font-semibold">Recent Operations</h2>
      <div className="max-h-[410px] space-y-3 overflow-auto pr-2">
        {operations.map((operation) => (
          <div key={operation.id} className="border-b border-white/10 pb-3">
            <p className="truncate text-sm font-semibold">{operation.file_name}</p>
            <div className="mt-1 flex items-center gap-2 text-xs uppercase tracking-[0.16em]">
              <CheckCircle2 className="h-4 w-4 text-mint" />
              <span className="font-bold text-mint">{operation.action}</span>
              {operation.category ? <span className="text-zinc-500">-&gt; {operation.category}</span> : null}
            </div>
          </div>
        ))}
        {operations.length === 0 ? <p className="text-sm text-zinc-500">No operations yet.</p> : null}
      </div>
    </aside>
  );
}
