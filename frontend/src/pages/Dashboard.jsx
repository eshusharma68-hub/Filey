import { BarChart3, Copy, FolderCog, Grid2X2, Image, Loader2, RefreshCw, Search, Sparkles, UploadCloud } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
  const [activeTab, setActiveTab] = useState("files");
  const [selectedFile, setSelectedFile] = useState(null);
  const [status, setStatus] = useState("Ready");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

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
      await refresh();
    } catch (error) {
      setStatus(error.message);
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
      await refresh();
      setActiveTab("files");
    } catch (error) {
      setStatus(error.message);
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
    { id: "files", label: "Files", icon: Grid2X2 },
    { id: "images", label: "Images", icon: Image },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "duplicates", label: "Duplicates", icon: Copy },
  ];

  return (
    <main
      className="grid min-h-screen grid-cols-1 xl:grid-cols-[1fr_405px]"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      <div className="space-y-6 p-5 md:p-8">
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-normal">AI File Organizer</h1>
            <p className="mt-2 text-zinc-400">Select a folder, index files, and let Filey retrieve or organize them locally.</p>
          </div>
          <div className="glass flex flex-wrap items-center gap-3 rounded-lg p-3">
            <div className="relative min-w-[280px] flex-1">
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
        </header>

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

        <div className="glass flex flex-wrap items-center gap-3 rounded-lg p-3">
          <div className="relative min-w-[260px] flex-1">
            <Search className="absolute left-3 top-3.5 h-5 w-5 text-zinc-500" />
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search indexed files..."
              className="w-full rounded-md border border-white/10 bg-black/40 py-3 pl-11 pr-3 outline-none focus:border-flare"
            />
          </div>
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
          {activeTab === "files" ? <FileGrid files={files} query={filter} onSelect={setSelectedFile} duplicateIds={duplicateIds} /> : null}
          {activeTab === "images" ? <ImageSearchPanel onSelect={setSelectedFile} /> : null}
          {activeTab === "analytics" ? <AnalyticsPanel analytics={analytics} /> : null}
          {activeTab === "duplicates" ? <DuplicatesPanel duplicates={duplicates} onSelect={setSelectedFile} /> : null}
          <HistoryPanel operations={operations} />
        </div>
      </div>
      <ChatPanel onRefresh={refresh} />
      <FilePreviewModal file={selectedFile} onClose={() => setSelectedFile(null)} onUpdated={refresh} />
    </main>
  );
}
