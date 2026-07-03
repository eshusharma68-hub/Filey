const API_BASE = "/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: options.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Filey request failed");
  return data;
}

export const api = {
  health: () => request("/health"),
  files: () => request("/files"),
  file: (id) => request(`/file/${id}`),
  history: () => request("/history"),
  analytics: () => request("/analytics"),
  duplicates: () => request("/duplicates"),
  scan: (folder) => request("/scan", { method: "POST", body: JSON.stringify({ folder }) }),
  organize: (folder) => request("/organize", { method: "POST", body: JSON.stringify({ folder }) }),
  upload: (files) => {
    const form = new FormData();
    Array.from(files).forEach((file) => form.append("files", file));
    return request("/upload", { method: "POST", body: form });
  },
  summary: (id, force = false) => request(`/summary/${id}`, { method: "POST", body: JSON.stringify({ force }) }),
  openFile: (id) => request(`/open-file/${id}`, { method: "POST", body: JSON.stringify({}) }),
  search: (query) => request("/search", { method: "POST", body: JSON.stringify({ query, top_k: 6 }) }),
  imageSearch: (query) => request("/image-search", { method: "POST", body: JSON.stringify({ query, top_k: 6 }) }),
  chat: (query) => request("/chat", { method: "POST", body: JSON.stringify({ query }) })
};

export const previewUrl = (id) => `${API_BASE}/file-preview/${id}`;
