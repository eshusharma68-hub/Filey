import { Image, Loader2, Search } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { api, previewUrl } from "../api/filey";

export default function ImageSearchPanel({ onSelect }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!query.trim() || busy) return;
    setBusy(true);
    setError("");
    setSearched(true);
    try {
      const data = await api.imageSearch(query.trim());
      setResults(data.results || []);
    } catch (err) {
      setError(err.message);
      setResults([]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Semantic Image Search</h2>
        <span className="rounded-md bg-neon/15 px-3 py-1 text-sm font-semibold text-flare">{results.length} matches</span>
      </div>
      <form onSubmit={submit} className="glass flex flex-wrap items-center gap-3 rounded-lg p-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="absolute left-3 top-3.5 h-5 w-5 text-zinc-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder='Try "black and white photo", "dog", "invoice screenshot"...'
            className="w-full rounded-md border border-white/10 bg-black/40 py-3 pl-11 pr-3 outline-none focus:border-flare"
          />
        </div>
        <button disabled={busy} className="rounded-md bg-neon px-4 py-3 font-semibold text-white shadow-glow">
          {busy ? <Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> : <Image className="mr-2 inline h-4 w-4" />}
          Search
        </button>
      </form>

      {error ? <div className="glass rounded-lg border-rose-400/30 p-4 text-sm text-rose-200">{error}</div> : null}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {results.map((result, index) => (
          <motion.article
            key={result.path}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.03 }}
            onClick={() => onSelect?.(result)}
            className="glass cursor-pointer overflow-hidden rounded-lg transition hover:border-flare/60"
          >
            <div className="aspect-[4/3] overflow-hidden bg-black/60">
              <img src={previewUrl(result.id)} alt={result.name} className="h-full w-full object-cover" />
            </div>
            <div className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-semibold">{result.name}</p>
                <span className="text-sm font-bold text-flare">{result.score}%</span>
              </div>
              <p className="truncate text-xs uppercase tracking-[0.14em] text-zinc-500">{result.category || "Image"}</p>
            </div>
          </motion.article>
        ))}
      </div>

      {!busy && searched && results.length === 0 && !error ? (
        <div className="glass flex min-h-[220px] items-center justify-center rounded-lg text-sm text-zinc-500">
          No images matched that query yet.
        </div>
      ) : null}
      {!busy && !searched ? (
        <div className="glass flex min-h-[220px] items-center justify-center rounded-lg text-sm text-zinc-500">
          Search indexed images by meaning, scene, object, color, or OCR text.
        </div>
      ) : null}
    </section>
  );
}
