const API_BASE = import.meta.env.VITE_API_URL || "/api";

function getToken() {
  return localStorage.getItem("repox_token");
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // Auth & Users
  signup: (payload) =>
    request("/users/signup", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) =>
    request("/users/login", { method: "POST", body: JSON.stringify(payload) }),
  getUsers: () => request("/users"),
  getUserProfile: (id) => request(`/users/${id}`),
  updateUserProfile: (id, payload) =>
    request(`/users/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  toggleFollowUser: (id) =>
    request(`/users/${id}/follow`, { method: "POST" }),

  // Repositories
  getRepos: (search = "") =>
    request(`/repos${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  getUserRepos: (userId) => request(`/repos/user/${userId}`),
  getRepoById: (id) => request(`/repos/${id}`),
  createRepo: (payload) =>
    request("/repos", { method: "POST", body: JSON.stringify(payload) }),
  updateRepo: (id, payload) =>
    request(`/repos/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteRepo: (id) => request(`/repos/${id}`, { method: "DELETE" }),
  toggleVisibility: (id) =>
    request(`/repos/${id}/visibility`, { method: "PATCH" }),
  toggleStar: (id) => request(`/repos/${id}/star`, { method: "POST" }),
  createCommit: (id, payload) =>
    request(`/repos/${id}/commits`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revertCommit: (id, commitId) =>
    request(`/repos/${id}/commits/${commitId}/revert`, { method: "POST" }),
  syncLocalCommits: (id) =>
    request(`/repos/${id}/sync-local`, { method: "POST" }),
  syncS3Commits: (id) =>
    request(`/repos/${id}/sync-s3`, { method: "POST" }),
  deleteFile: (id, payload) =>
    request(`/repos/${id}/files`, {
      method: "DELETE",
      body: JSON.stringify(payload),
    }),
  downloadRepoZip: async (id, repoName) => {
    const token = getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(`${API_BASE}/repos/${id}/download`, { headers });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Download failed (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${repoName || "repository"}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Issues
  getIssues: (repoId, status = "") =>
    request(`/issues/${repoId}${status ? `?status=${status}` : ""}`),
  createIssue: (repoId, payload) =>
    request(`/issues/${repoId}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateIssue: (issueId, payload) =>
    request(`/issues/detail/${issueId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteIssue: (issueId) =>
    request(`/issues/detail/${issueId}`, { method: "DELETE" }),
};
