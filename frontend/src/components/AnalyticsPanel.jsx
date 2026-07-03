import { BarChart3, PieChart } from "lucide-react";

function formatSize(size = 0) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function pieSegments(distribution) {
  const entries = Object.entries(distribution || {});
  const total = entries.reduce((sum, [, value]) => sum + value, 0) || 1;
  let offset = 25;
  const colors = ["#d400ff", "#7c3aed", "#14f195", "#38bdf8", "#f97316", "#fb7185"];
  return entries.map(([label, value], index) => {
    const percent = (value / total) * 100;
    const segment = { label, value, percent, color: colors[index % colors.length], dash: `${percent} ${100 - percent}`, offset };
    offset -= percent;
    return segment;
  });
}

export default function AnalyticsPanel({ analytics }) {
  const distribution = analytics?.category_distribution || {};
  const segments = pieSegments(distribution);
  const maxCategory = Math.max(1, ...Object.values(distribution));

  if (!analytics) {
    return <div className="glass rounded-lg p-5 text-sm text-zinc-500">Analytics will appear after the backend responds.</div>;
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Folder Analytics</h2>
        <span className="rounded-md bg-neon/15 px-3 py-1 text-sm font-semibold text-flare">{analytics.most_common_category}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="glass rounded-lg p-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-zinc-300">
            <PieChart className="h-4 w-4 text-flare" />Category Distribution
          </div>
          <div className="flex items-center justify-center">
            <svg viewBox="0 0 42 42" className="h-44 w-44 -rotate-90">
              <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="rgba(255,255,255,0.08)" strokeWidth="7" />
              {segments.map((segment) => (
                <circle
                  key={segment.label}
                  cx="21"
                  cy="21"
                  r="15.915"
                  fill="transparent"
                  stroke={segment.color}
                  strokeWidth="7"
                  strokeDasharray={segment.dash}
                  strokeDashoffset={segment.offset}
                />
              ))}
            </svg>
          </div>
          <div className="mt-4 space-y-2">
            {segments.map((segment) => (
              <div key={segment.label} className="flex items-center justify-between text-sm">
                <span className="truncate text-zinc-400"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: segment.color }} />{segment.label}</span>
                <span className="font-semibold text-zinc-100">{segment.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass rounded-lg p-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-zinc-300">
            <BarChart3 className="h-4 w-4 text-flare" />Category Bars
          </div>
          <div className="space-y-3">
            {Object.entries(distribution).map(([label, value]) => (
              <div key={label}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-zinc-400">{label}</span>
                  <span className="font-semibold">{value}</span>
                </div>
                <div className="h-2 rounded-full bg-white/10">
                  <div className="h-2 rounded-full bg-neon shadow-glow" style={{ width: `${Math.max(8, (value / maxCategory) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="glass rounded-lg p-5">
          <h3 className="mb-3 font-semibold">Largest Files</h3>
          <div className="space-y-2">
            {(analytics.largest_files || []).map((file) => (
              <div key={file.path} className="flex items-center justify-between gap-3 rounded-md bg-black/40 p-3 text-sm">
                <span className="truncate">{file.name}</span>
                <span className="font-semibold text-flare">{formatSize(file.size)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="glass rounded-lg p-5">
          <h3 className="mb-3 font-semibold">Recent Indexing Activity</h3>
          <div className="space-y-2">
            {(analytics.recent_activity || []).map((item) => (
              <div key={item.id} className="rounded-md bg-black/40 p-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="truncate font-semibold">{item.file_name}</span>
                  <span className="text-xs font-bold text-flare">{item.action}</span>
                </div>
                <p className="mt-1 truncate text-xs text-zinc-500">{item.created_at}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
