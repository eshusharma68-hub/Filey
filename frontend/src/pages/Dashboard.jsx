import { BarChart3, CheckCircle2, Copy, Database, FolderCog, Grid2X2, Home, Image, Loader2, MessageSquare, RefreshCw, Search, Settings, Sparkles, UploadCloud } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/filey";
import AnalyticsPanel from "../components/AnalyticsPanel";
import ChatPanel from "../components/ChatPanel";
import DuplicatesPanel from "../components/DuplicatesPanel";
import FileGrid from "../components/FileGrid";
import FilePreviewModal from "../components/FilePreviewModal";
import HistoryPanel from "../components/HistoryPanel";
import ImageSearchPanel from "../components/ImageSearchPanel";
import Stat from "../components/Stat";

export default function Dashboard() {
  const [folder, setFolder] = useState("");
  const [filter, setFilter] = useState("");
  const [files, setFiles] = useState([]);
  const [operations, setOperations] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [duplicates, setDuplicates] = useState({ exact_groups: [], same_name_groups: [] });
  const [activeTab, setActiveTab] = useState("dashboard");
  const [selectedFile, setSelectedFile] = useState(null);
  const [status, setStatus] = useState("Ready");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const searchRef = useRef(null);
  const toastTimerRef = useRef(null);

  function notify(message) {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 2600);
  }

  async function refresh() {
    const [fileData, historyData, analyticsData, duplicateData] = await Promise.all([
      api.files(),
      api.history(),
      api.analytics(),
      api.duplicates()
    ]);
    setFiles(fileData.files);
    setOperations(historyData.operations);
    setAnalytics(analyticsData);
    setDuplicates(duplicateData);
  }

  useEffect(() => {
    refresh().catch(() => setStatus("Start the Flask backend to connect Filey."));
  }, []);

  useEffect(() => {
    function keydown(event) {
      if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape") setSelectedFile(null);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);

  async function run(action) {
    if (!folder.trim()) {
      setStatus("Enter a local folder path first.");
      return;
    }
    setBusy(true);
    setStatus(action === "scan" ? "Scanning local files..." : "Organizing files...");
    try {
      const data = action === "scan" ? await api.scan(folder.trim()) : await api.organize(folder.trim());
      setStatus(action === "scan" ? `Indexed ${data.indexed_count} files.` : `Moved ${data.moved_count} files.`);
      notify(action === "scan" ? `Indexed ${data.indexed_count} files` : `Organized ${data.moved_count} files`);
      await refresh();
    } catch (error) {
      setStatus(error.message);
      notify(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadFiles(fileList) {
    if (!fileList?.length) return;
    setBusy(true);
    setStatus(`Uploading and indexing ${fileList.length} file${fileList.length > 1 ? "s" : ""}...`);
    try {
      const data = await api.upload(fileList);
      setStatus(`Uploaded ${data.uploaded_count} files${data.skipped?.length ? `, skipped ${data.skipped.length}` : ""}.`);
      notify(`Uploaded ${data.uploaded_count} files`);
      await refresh();
      setActiveTab("files");
    } catch (error) {
      setStatus(error.message);
      notify(error.message);
    } finally {
      setBusy(false);
      setDragging(false);
    }
  }

  function drop(event) {
    event.preventDefault();
    setDragging(false);
    uploadFiles(event.dataTransfer.files);
  }

  const stats = useMemo(() => {
    const images = files.filter((file) => file.is_image).length;
    return {
      files: analytics?.total_files ?? files.length,
      images: analytics?.images ?? images,
      docs: analytics?.documents ?? files.length - images,
      folders: analytics?.folders ?? 0,
      duplicates: analytics?.duplicate_count ?? 0,
      avg: analytics?.average_file_size ?? 0,
    };
  }, [files, analytics]);

  const duplicateIds = useMemo(() => {
    const ids = new Set();
    (duplicates.exact_groups || []).forEach((group) => group.files?.slice(1).forEach((file) => ids.add(file.id)));
    return ids;
  }, [duplicates]);

  const tabs = [
    { id: "dashboard", label: "Dashboard", icon: Home },
    { id: "files", label: "Files", icon: Grid2X2 },
    { id: "images", label: "Images", icon: Image },
    { id: "chat", label: "AI Chat", icon: MessageSquare },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "duplicates", label: "Duplicates", icon: Copy },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning.";
    if (hour < 18) return "Good afternoon.";
    return "Good evening.";
  }, []);

  const suggestedPrompts = [
    "Find my passport",
    "Summarize DBMS notes",
    "Show invoices",
    "Find duplicate screenshots",
  ];

  return (
    <main
      className="grid min-h-screen grid-cols-1 xl:grid-cols-[236px_1fr_405px]"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      <aside className="hidden border-r border-white/10 bg-black/35 p-4 xl:block">
        <div className="mb-7 flex items-center gap-3 rounded-lg bg-white/[0.04] p-3">
          <div className="rounded-lg bg-neon/20 p-2 text-flare shadow-glow"><Database className="h-5 w-5" /></div>
          <div>
            <p className="font-semibold">Filey</p>
            <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Local AI OS</p>
          </div>
        </div>
        <nav className="space-y-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${activeTab === tab.id ? "bg-neon/15 text-flare" : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"}`}
              >
                <Icon className="h-4 w-4" />{tab.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-7 rounded-lg border border-white/10 bg-white/[0.03] p-3">
          <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">System</p>
          <p className="mt-2 text-sm text-zinc-300">{status}</p>
        </div>
      </aside>

      <div className="space-y-6 p-5 md:p-8">
        <motion.header
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-lg border border-white/10 bg-white/[0.035] p-5 shadow-glow md:p-7"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-flare">AI File Manager</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-normal md:text-5xl">{greeting}</h1>
              <p className="mt-3 text-zinc-400">Search anything in your files, scan folders, preview documents, and organize everything locally.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestedPrompts.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => {
                    setFilter(prompt);
                    setActiveTab(prompt.toLowerCase().includes("duplicate") ? "duplicates" : "files");
                    searchRef.current?.focus();
                  }}
                  className="rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-sm text-zinc-300 hover:border-flare/50 hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <div className="relative">
              <Search className="absolute left-4 top-4 h-6 w-6 text-zinc-500" />
              <input
                ref={searchRef}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Search documents, images, OCR, summaries, categories..."
                className="w-full rounded-lg border border-white/10 bg-black/50 py-4 pl-14 pr-16 text-lg outline-none transition focus:border-flare focus:shadow-glow"
              />
              <span className="absolute right-4 top-4 rounded-md border border-white/10 px-2 py-1 text-xs text-zinc-500">/</span>
            </div>
            <div className="glass flex flex-wrap items-center gap-3 rounded-lg p-2">
              <div className="relative min-w-[260px] flex-1">
                <FolderCog className="absolute left-3 top-3.5 h-5 w-5 text-zinc-500" />
                <input
                  value={folder}
                  onChange={(event) => setFolder(event.target.value)}
                  placeholder="/Users/pranavsharma/Downloads"
                  className="w-full rounded-md border border-white/10 bg-black/40 py-3 pl-11 pr-3 outline-none focus:border-flare"
                />
              </div>
              <button onClick={() => run("scan")} disabled={busy} className="rounded-md bg-white/10 px-4 py-3 font-semibold hover:bg-white/15">
                <RefreshCw className="mr-2 inline h-4 w-4" />Scan
              </button>
              <button onClick={() => run("organize")} disabled={busy} className="rounded-md bg-neon px-4 py-3 font-semibold text-white shadow-glow">
                <Sparkles className="mr-2 inline h-4 w-4" />Organize
              </button>
            </div>
          </div>
        </motion.header>

        <label className={`glass flex cursor-pointer flex-col items-center justify-center rounded-lg border-dashed p-6 text-center transition ${dragging ? "border-flare bg-neon/10" : ""}`}>
          <UploadCloud className="mb-2 h-7 w-7 text-flare" />
          <span className="font-semibold">Drop files here or click to upload</span>
          <span className="mt-1 text-sm text-zinc-500">Files are copied into the local Filey workspace, indexed, classified, and searchable immediately.</span>
          <input type="file" multiple className="hidden" onChange={(event) => uploadFiles(event.target.files)} />
        </label>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Stat label="Indexed" value={stats.files} />
          <Stat label="Documents" value={stats.docs} />
          <Stat label="Images" value={stats.images} />
          <Stat label="Folders" value={stats.folders} />
          <Stat label="Duplicates" value={stats.duplicates} />
          <Stat label="Avg Size" value={`${Math.round(stats.avg / 1024 || 0)} KB`} />
        </div>

        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-lg p-3 xl:hidden">
          <div className="flex rounded-lg border border-white/10 bg-black p-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3 py-2 text-sm ${activeTab === tab.id ? "bg-white/10 text-flare" : "text-zinc-500 hover:text-zinc-200"}`}
                >
                  <Icon className="mr-2 inline h-4 w-4" />{tab.label}
                </button>
              );
            })}
          </div>
          <span className="text-sm text-zinc-400">{status}</span>
          {busy ? <Loader2 className="h-5 w-5 animate-spin text-flare" /> : null}
        </div>

        <div className="grid gap-6 2xl:grid-cols-[1fr_360px]">
          {activeTab === "dashboard" ? <FileGrid files={files.slice(0, 12)} query={filter} onSelect={setSelectedFile} duplicateIds={duplicateIds} title="Recent Files" /> : null}
          {activeTab === "files" ? <FileGrid files={files} query={filter} onSelect={setSelectedFile} duplicateIds={duplicateIds} title="All Files" /> : null}
          {activeTab === "images" ? <ImageSearchPanel onSelect={setSelectedFile} /> : null}
          {activeTab === "chat" ? (
            <section className="glass flex min-h-[420px] items-center justify-center rounded-lg p-6 text-center text-zinc-400">
              The Filey assistant is pinned on the right. Try one of the suggested prompts or ask it to find, summarize, or compare files.
            </section>
          ) : null}
          {activeTab === "analytics" ? <AnalyticsPanel analytics={analytics} /> : null}
          {activeTab === "duplicates" ? <DuplicatesPanel duplicates={duplicates} onSelect={setSelectedFile} /> : null}
          {activeTab === "settings" ? (
            <section className="glass min-h-[420px] rounded-lg p-6">
              <h2 className="text-lg font-semibold">Settings</h2>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                <div className="rounded-lg bg-black/40 p-4">
                  <p className="font-semibold">Local-first mode</p>
                  <p className="mt-1 text-sm text-zinc-500">SQLite, embeddings, summaries, OCR text, and uploads stay on this machine.</p>
                </div>
                <div className="rounded-lg bg-black/40 p-4">
                  <p className="font-semibold">Model fallback</p>
                  <p className="mt-1 text-sm text-zinc-500">Search gracefully falls back when CLIP or SentenceTransformer models are unavailable.</p>
                </div>
              </div>
            </section>
          ) : null}
          <HistoryPanel operations={operations} />
        </div>
      </div>
      <ChatPanel onRefresh={refresh} />
      <FilePreviewModal file={selectedFile} onClose={() => setSelectedFile(null)} onUpdated={refresh} />
      <AnimatePresence>
        {toast ? (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed left-1/2 top-5 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-lg border border-white/10 bg-black/80 px-4 py-3 text-sm shadow-glow backdrop-blur"
          >
            <CheckCircle2 className="h-4 w-4 text-mint" />{toast}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </main>
  );
}
