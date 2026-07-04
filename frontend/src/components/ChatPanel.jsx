import { Bot, Image, Search, Send, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { api, previewUrl } from "../api/filey";

export default function ChatPanel({ onRefresh }) {
  const [mode, setMode] = useState("documents");
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const suggestions = ["Find my finance files", "Show DBMS notes", "Find black and white images", "Where is my resume"];

  async function ask(text) {
    if (!text.trim() || busy) return;
    setMessages((items) => [...items, { role: "user", content: text }]);
    setQuery("");
    setBusy(true);
    try {
      const data = mode === "images" ? await api.imageSearch(text) : await api.chat(text);
      const results = data.results || data.sources || [];
      setMessages((items) => [
        ...items,
        {
          role: "assistant",
          content: data.answer || "Found relevant local matches.",
          results
        }
      ]);
      onRefresh?.();
    } catch (error) {
      setMessages((items) => [...items, { role: "assistant", content: error.message, results: [] }]);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    ask(query.trim());
  }

  return (
    <aside className="flex h-full min-h-[680px] flex-col border-l border-white/10 bg-black/40">
      <header className="flex items-center gap-3 border-b border-white/10 p-5">
        <div className="rounded-lg bg-neon/20 p-2 text-flare shadow-glow"><Bot className="h-5 w-5" /></div>
        <div>
          <h2 className="font-semibold">Filey</h2>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-flare">Agent Online</p>
        </div>
      </header>
      <div className="flex-1 space-y-4 overflow-auto p-5">
        {messages.length === 0 ? (
          <div className="glass rounded-lg p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-300">
              <Sparkles className="h-4 w-4 text-flare" />Suggested prompts
            </div>
            <div className="space-y-2">
              {suggestions.map((item) => (
                <button
                  key={item}
                  onClick={() => ask(item)}
                  className="block w-full rounded-md bg-black/40 px-3 py-2 text-left text-sm text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {messages.map((message, index) => (
          <motion.div
            key={`${message.role}-${index}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={message.role === "user" ? "ml-8 rounded-lg bg-neon px-4 py-3 text-white" : "glass rounded-lg p-4"}
          >
            <p className="text-sm leading-6">{message.content}</p>
            {message.results?.length ? (
              <div className="mt-4 space-y-2">
                <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Attached Files</p>
                {message.results.map((result) => (
                  <div key={result.path} className="rounded-md bg-black/60 p-3">
                    <div className="flex items-center gap-3">
                      {result.is_image ? (
                        <img src={previewUrl(result.id)} alt={result.name} className="h-11 w-11 rounded-md object-cover" />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-sm font-semibold">{result.name}</span>
                          <span className="text-xs font-bold text-flare">{result.score}%</span>
                        </div>
                        <p className="truncate text-xs text-zinc-500">{result.category || result.document_type || "Local file"}</p>
                      </div>
                    </div>
                    {result.semantic_score !== undefined ? (
                      <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                        Semantic {result.semantic_score}% · Keyword {result.keyword_score}%
                      </p>
                    ) : null}
                    {result.preview ? <p className="mt-2 line-clamp-2 text-xs text-zinc-400">{result.preview}</p> : null}
                  </div>
                ))}
              </div>
            ) : null}
          </motion.div>
        ))}
        {busy ? (
          <div className="inline-flex rounded-full bg-white/10 px-4 py-2 text-xs uppercase tracking-[0.18em] text-zinc-400">
            Gathering local context...
          </div>
        ) : null}
      </div>
      <footer className="border-t border-white/10 p-5">
        <div className="mb-3 inline-flex rounded-lg border border-white/10 bg-black p-1">
          <button className={`rounded-md px-3 py-2 text-sm ${mode === "documents" ? "bg-white/10 text-flare" : "text-zinc-500"}`} onClick={() => setMode("documents")}>
            <Search className="mr-2 inline h-4 w-4" />Documents
          </button>
          <button className={`rounded-md px-3 py-2 text-sm ${mode === "images" ? "bg-white/10 text-flare" : "text-zinc-500"}`} onClick={() => setMode("images")}>
            <Image className="mr-2 inline h-4 w-4" />Images
          </button>
        </div>
        <form className="flex gap-2" onSubmit={submit}>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ask Filey..."
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black px-4 py-3 outline-none focus:border-flare"
          />
          <button className="rounded-lg bg-neon px-4 text-white shadow-glow" type="submit" aria-label="Send">
            <Send className="h-5 w-5" />
          </button>
        </form>
      </footer>
    </aside>
  );
}
