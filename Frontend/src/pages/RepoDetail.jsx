import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Code2,
  GitCommit,
  AlertCircle,
  Settings,
  Star,
  Globe,
  Lock,
  FileText,
  RotateCcw,
  RefreshCw,
  CloudDownload,
  Download,
  Pencil,
  Copy,
  Trash2,
  CheckCircle2,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function RepoDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [repo, setRepo] = useState(null);
  const [tab, setTab] = useState("code");
  const [selectedFile, setSelectedFile] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [syncingS3, setSyncingS3] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [inlineEditing, setInlineEditing] = useState(false);
  const [inlineContent, setInlineContent] = useState("");
  const [inlineMessage, setInlineMessage] = useState("");

  // Commit form
  const [filePath, setFilePath] = useState("");
  const [fileContent, setFileContent] = useState("");
  const [commitMessage, setCommitMessage] = useState("");

  // Issue form
  const [issueFilter, setIssueFilter] = useState("all");
  const [issueTitle, setIssueTitle] = useState("");
  const [issueDesc, setIssueDesc] = useState("");

  // Settings form
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const loadRepo = async () => {
    setError("");
    try {
      const data = await api.getRepoById(id);
      setRepo(data);
      setEditName(data.name || "");
      setEditDesc(data.description || "");
      if (data.content?.length > 0 && !selectedFile) {
        setSelectedFile(data.content[0]);
      } else if (selectedFile) {
        const updated = data.content?.find((f) => f.path === selectedFile.path);
        setSelectedFile(updated || data.content?.[0] || null);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadRepo();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !repo) {
    return (
      <div className="container">
        <div className="error-box">{error}</div>
      </div>
    );
  }

  if (!repo) {
    return <div className="container muted">Loading repository...</div>;
  }

  const isLocalHost =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

  const isOwner = user && repo.owner && user._id === repo.owner._id;
  const isStarred =
    user &&
    Array.isArray(repo.stars) &&
    repo.stars.some((uid) => uid === user._id);

  const handleStar = async () => {
    try {
      const res = await api.toggleStar(repo._id);
      setRepo((prev) => ({ ...prev, stars: res.stars }));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCommitFile = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await api.createCommit(repo._id, {
        message: commitMessage,
        files: [{ path: filePath, content: fileContent }],
      });
      setRepo((prev) => ({
        ...res.repository,
        owner: prev.owner,
        issues: prev.issues,
      }));
      const saved = res.repository.content.find((f) => f.path === filePath.trim());
      if (saved) setSelectedFile(saved);
      setCommitMessage("");
      setNotice(`Committed "${res.commit.message}"`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSyncLocal = async () => {
    setError("");
    setNotice("");
    try {
      const res = await api.syncLocalCommits(repo._id);
      setRepo((prev) => ({
        ...res.repository,
        owner: prev.owner,
        issues: prev.issues,
      }));
      setNotice(`Imported ${res.importedCount} local commit(s).`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSyncS3 = async () => {
    setError("");
    setNotice("");
    setSyncingS3(true);
    try {
      const res = await api.syncS3Commits(repo._id);
      setRepo((prev) => ({
        ...res.repository,
        owner: prev.owner,
        issues: prev.issues,
      }));
      setNotice(
        res.importedCount > 0
          ? `Imported ${res.importedCount} new commit(s) from S3 (${res.bucket}).`
          : `Already up-to-date with S3 (${res.bucket}).`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncingS3(false);
    }
  };

  const handleDownloadZip = async () => {
    setError("");
    setDownloadingZip(true);
    try {
      await api.downloadRepoZip(repo._id, repo.name);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadSingleFile = (file) => {
    const blob = new Blob([file.content || ""], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.path.split("/").pop() || "file.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveInlineEdit = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;
    setError("");
    setNotice("");
    try {
      const msg = inlineMessage.trim() || `Update ${selectedFile.path}`;
      const res = await api.createCommit(repo._id, {
        message: msg,
        files: [{ path: selectedFile.path, content: inlineContent }],
      });
      setRepo((prev) => ({
        ...res.repository,
        owner: prev.owner,
        issues: prev.issues,
      }));
      const updated = res.repository.content.find(
        (f) => f.path === selectedFile.path
      );
      if (updated) setSelectedFile(updated);
      setInlineEditing(false);
      setInlineMessage("");
      setNotice(`Committed "${res.commit.message}"`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteFile = async (targetPath) => {
    if (!window.confirm(`Delete "${targetPath}" and commit removal?`)) return;
    setError("");
    setNotice("");
    try {
      const res = await api.deleteFile(repo._id, {
        filePath: targetPath,
        message: `Delete ${targetPath}`,
      });
      setRepo((prev) => ({
        ...res.repository,
        owner: prev.owner,
        issues: prev.issues,
      }));
      setInlineEditing(false);
      setSelectedFile(res.repository.content?.[0] || null);
      setNotice(`Deleted ${targetPath}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRevert = async (commitId) => {
    setError("");
    setNotice("");
    try {
      const res = await api.revertCommit(repo._id, commitId);
      setRepo((prev) => ({
        ...res.repository,
        owner: prev.owner,
        issues: prev.issues,
      }));
      setNotice(`Reverted to commit ${commitId.slice(0, 8)}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateIssue = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const created = await api.createIssue(repo._id, {
        title: issueTitle,
        description: issueDesc,
      });
      setRepo((prev) => ({
        ...prev,
        issues: [created, ...(prev.issues || [])],
      }));
      setIssueTitle("");
      setIssueDesc("");
      setNotice("Issue created.");
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleIssue = async (issue) => {
    setError("");
    try {
      const nextStatus = issue.status === "open" ? "closed" : "open";
      const updated = await api.updateIssue(issue._id, { status: nextStatus });
      setRepo((prev) => ({
        ...prev,
        issues: prev.issues.map((i) => (i._id === issue._id ? updated : i)),
      }));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteIssue = async (issueId) => {
    setError("");
    try {
      await api.deleteIssue(issueId);
      setRepo((prev) => ({
        ...prev,
        issues: prev.issues.filter((i) => i._id !== issueId),
      }));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const updated = await api.updateRepo(repo._id, {
        name: editName,
        description: editDesc,
      });
      setRepo((prev) => ({
        ...prev,
        name: updated.name,
        description: updated.description,
      }));
      setNotice("Repository settings updated.");
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleVisibility = async () => {
    setError("");
    try {
      const res = await api.toggleVisibility(repo._id);
      setRepo((prev) => ({ ...prev, visibility: res.visibility }));
      setNotice(
        `Repository is now ${res.visibility ? "Public" : "Private"}.`
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRepo = async () => {
    if (!window.confirm(`Delete repository "${repo.name}" permanently?`)) return;
    try {
      await api.deleteRepo(repo._id);
      navigate("/");
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredIssues = (repo.issues || []).filter((i) =>
    issueFilter === "all" ? true : i.status === issueFilter
  );

  return (
    <div className="container">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: "1.4rem" }}>
              <Link to={`/profile/${repo.owner?._id}`}>
                {repo.owner?.username}
              </Link>{" "}
              / {repo.name}
            </h1>
            <span className="badge">
              {repo.visibility ? (
                <>
                  <Globe size={11} /> Public
                </>
              ) : (
                <>
                  <Lock size={11} /> Private
                </>
              )}
            </span>
          </div>
          {repo.description && (
            <p className="muted" style={{ margin: "6px 0 0" }}>
              {repo.description}
            </p>
          )}
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {isOwner && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleSyncS3}
                disabled={syncingS3}
                title="Import commits pushed via CLI to your AWS S3 bucket"
              >
                <CloudDownload size={14} />{" "}
                {syncingS3 ? "Syncing S3..." : "Sync from S3"}
              </button>
              {isLocalHost && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleSyncLocal}
                  title="Import commits from local Backend/.git/commits"
                >
                  <RefreshCw size={14} /> Sync Local .git
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={handleDownloadZip}
            disabled={downloadingZip}
            title="Download all repository files as a ZIP archive"
          >
            <Download size={14} />{" "}
            {downloadingZip ? "Preparing ZIP..." : "Download ZIP"}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleStar}
            disabled={!user}
          >
            <Star
              size={14}
              fill={isStarred ? "#e3b341" : "none"}
              color={isStarred ? "#e3b341" : "currentColor"}
            />
            <span>Star ({repo.stars?.length || 0})</span>
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === "code" ? "active" : ""}`}
          onClick={() => setTab("code")}
        >
          <Code2 size={15} /> Code ({repo.content?.length || 0})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "commits" ? "active" : ""}`}
          onClick={() => setTab("commits")}
        >
          <GitCommit size={15} /> Commits ({repo.commits?.length || 0})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "issues" ? "active" : ""}`}
          onClick={() => setTab("issues")}
        >
          <AlertCircle size={15} /> Issues ({repo.issues?.length || 0})
        </button>
        {isOwner && (
          <button
            type="button"
            className={`tab-btn ${tab === "settings" ? "active" : ""}`}
            onClick={() => setTab("settings")}
          >
            <Settings size={15} /> Settings
          </button>
        )}
      </div>

      {tab === "code" && (
        <div className="dashboard-grid">
          <div className="card">
            <h3 className="card-title">Files</h3>
            {repo.content?.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {repo.content.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    className="btn btn-sm"
                    style={{
                      justifyContent: "flex-start",
                      borderColor:
                        selectedFile?.path === file.path
                          ? "var(--accent)"
                          : "var(--border)",
                    }}
                    onClick={() => {
                      setSelectedFile(file);
                      setInlineEditing(false);
                    }}
                  >
                    <FileText size={14} />
                    <span>{file.path}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
                No files committed yet.
              </p>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div className="card" style={{ padding: "12px 16px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <span className="muted" style={{ fontSize: "0.85rem" }}>
                  Clone via CLI:{" "}
                  <code>
                    repox clone {repo.owner?.username}/{repo.name}
                  </code>
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `repox clone ${repo.owner?.username}/${repo.name}`
                    );
                    setNotice("Copied clone command to clipboard.");
                  }}
                >
                  <Copy size={13} /> Copy
                </button>
              </div>
            </div>

            {selectedFile && (
              <div className="card">
                <div className="card-title">
                  <span>{selectedFile.path}</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleDownloadSingleFile(selectedFile)}
                      title="Download this file"
                    >
                      <Download size={13} /> Raw
                    </button>
                    {isOwner && !inlineEditing && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setInlineContent(selectedFile.content || "");
                            setInlineMessage(`Update ${selectedFile.path}`);
                            setInlineEditing(true);
                          }}
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDeleteFile(selectedFile.path)}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {inlineEditing ? (
                  <form onSubmit={handleSaveInlineEdit}>
                    <div className="form-group">
                      <textarea
                        className="textarea code-editor"
                        value={inlineContent}
                        onChange={(e) => setInlineContent(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Commit message</label>
                      <input
                        className="input"
                        value={inlineMessage}
                        onChange={(e) => setInlineMessage(e.target.value)}
                        placeholder={`Update ${selectedFile.path}`}
                        required
                      />
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="submit" className="btn btn-primary btn-sm">
                        Commit changes
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setInlineEditing(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <pre className="code-block">
                    {selectedFile.content || "(empty file)"}
                  </pre>
                )}
              </div>
            )}

            {isOwner && (
              <div className="card">
                <h3 className="card-title">Create New File &amp; Commit</h3>
                <form onSubmit={handleCommitFile}>
                  <div className="form-group">
                    <label className="form-label">File path</label>
                    <input
                      className="input"
                      value={filePath}
                      onChange={(e) => setFilePath(e.target.value)}
                      placeholder="src/index.js"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">File content</label>
                    <textarea
                      className="textarea code-editor"
                      value={fileContent}
                      onChange={(e) => setFileContent(e.target.value)}
                      placeholder="Write your code here..."
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Commit message</label>
                    <input
                      className="input"
                      value={commitMessage}
                      onChange={(e) => setCommitMessage(e.target.value)}
                      placeholder="feat: add index.js"
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Commit changes
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "commits" && (
        <div className="repo-list">
          {repo.commits?.length ? (
            repo.commits.map((c) => (
              <div key={c.commitId} className="repo-item">
                <div>
                  <div style={{ fontWeight: 600 }}>{c.message}</div>
                  <div className="repo-meta">
                    <span>
                      <code>{c.commitId.slice(0, 8)}</code>
                    </span>
                    <span>Author: {c.author || "unknown"}</span>
                    <span>{new Date(c.date).toLocaleString()}</span>
                    <span>{c.files?.length || 0} file(s)</span>
                  </div>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleRevert(c.commitId)}
                  >
                    <RotateCcw size={13} /> Revert
                  </button>
                )}
              </div>
            ))
          ) : (
            <div className="card muted">No commits yet.</div>
          )}
        </div>
      )}

      {tab === "issues" && (
        <div className="dashboard-grid">
          <div className="card">
            <h3 className="card-title">New Issue</h3>
            {user ? (
              <form onSubmit={handleCreateIssue}>
                <div className="form-group">
                  <label className="form-label">Title</label>
                  <input
                    className="input"
                    value={issueTitle}
                    onChange={(e) => setIssueTitle(e.target.value)}
                    placeholder="Bug or feature title"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea
                    className="textarea"
                    value={issueDesc}
                    onChange={(e) => setIssueDesc(e.target.value)}
                    placeholder="Describe the issue..."
                    required
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  Submit Issue
                </button>
              </form>
            ) : (
              <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
                <Link to="/auth">Sign in</Link> to open an issue.
              </p>
            )}
          </div>

          <div>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              {["all", "open", "closed"].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`btn btn-sm ${
                    issueFilter === st ? "btn-primary" : ""
                  }`}
                  onClick={() => setIssueFilter(st)}
                >
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </button>
              ))}
            </div>

            {filteredIssues.length === 0 ? (
              <div className="card muted">No issues in this view.</div>
            ) : (
              <div className="repo-list">
                {filteredIssues.map((issue) => {
                  const canModify =
                    user &&
                    (isOwner || issue.author?._id === user._id);

                  return (
                    <div key={issue._id} className="repo-item">
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <span
                            className={`badge ${
                              issue.status === "open"
                                ? "badge-open"
                                : "badge-closed"
                            }`}
                          >
                            {issue.status === "open" ? (
                              <AlertCircle size={11} />
                            ) : (
                              <CheckCircle2 size={11} />
                            )}
                            {issue.status}
                          </span>
                          <strong>{issue.title}</strong>
                        </div>
                        <p
                          className="muted"
                          style={{ margin: "6px 0 0", fontSize: "0.88rem" }}
                        >
                          {issue.description}
                        </p>
                        <div className="repo-meta">
                          <span>
                            Opened by {issue.author?.username || "user"}
                          </span>
                          <span>
                            {new Date(issue.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>

                      {canModify && (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleToggleIssue(issue)}
                          >
                            {issue.status === "open" ? "Close" : "Reopen"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteIssue(issue._id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "settings" && isOwner && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h3 className="card-title">Repository Settings</h3>
          <form onSubmit={handleSaveSettings}>
            <div className="form-group">
              <label className="form-label">Repository name</label>
              <input
                className="input"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <input
                className="input"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">
              Save Changes
            </button>
          </form>

          <hr
            style={{
              border: "none",
              borderTop: "1px solid var(--border)",
              margin: "20px 0",
            }}
          />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 14,
            }}
          >
            <div>
              <strong>Visibility</strong>
              <div className="muted" style={{ fontSize: "0.84rem" }}>
                Currently {repo.visibility ? "Public" : "Private"}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleToggleVisibility}
            >
              Switch to {repo.visibility ? "Private" : "Public"}
            </button>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <strong style={{ color: "var(--danger)" }}>
                Delete Repository
              </strong>
              <div className="muted" style={{ fontSize: "0.84rem" }}>
                Removes repository, commits, and all issues.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleDeleteRepo}
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
