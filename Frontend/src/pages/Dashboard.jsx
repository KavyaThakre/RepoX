import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Star,
  Lock,
  Globe,
  GitCommit,
  AlertCircle,
  Terminal,
  Plus,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function Dashboard() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";

  const [repos, setRepos] = useState([]);
  const [myRepos, setMyRepos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const all = await api.getRepos(query);
      setRepos(all);
      if (user?._id) {
        const mine = await api.getUserRepos(user._id);
        setMyRepos(mine);
      } else {
        setMyRepos([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [query, user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleStar = async (repoId) => {
    if (!user) return;
    try {
      const res = await api.toggleStar(repoId);
      setRepos((prev) =>
        prev.map((r) => (r._id === repoId ? { ...r, stars: res.stars } : r))
      );
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="container">
      <div className="dashboard-grid">
        <aside style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <div className="card-title">
              <span>Your Repositories</span>
              {user && (
                <Link to="/new" className="btn btn-primary btn-sm">
                  <Plus size={14} /> New
                </Link>
              )}
            </div>

            {!user ? (
              <p className="muted" style={{ fontSize: "0.88rem", margin: 0 }}>
                <Link to="/auth">Sign in</Link> to create repositories, commit
                files, and track issues.
              </p>
            ) : myRepos.length === 0 ? (
              <p className="muted" style={{ fontSize: "0.88rem", margin: 0 }}>
                No repositories yet. Create your first one!
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {myRepos.map((repo) => (
                  <Link
                    key={repo._id}
                    to={`/repo/${repo._id}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "6px 8px",
                      borderRadius: 6,
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                      color: "var(--text)",
                      fontSize: "0.88rem",
                    }}
                  >
                    <span>{repo.name}</span>
                    {repo.visibility ? (
                      <Globe size={13} className="muted" />
                    ) : (
                      <Lock size={13} className="muted" />
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Terminal size={16} /> RepoX CLI
              </span>
            </div>
            <div className="cli-box">
              node index.js init
              <br />
              node index.js add .
              <br />
              node index.js commit &quot;feat: init&quot;
              <br />
              node index.js status
              <br />
              node index.js log
              <br />
              node index.js push
              <br />
              node index.js pull
              <br />
              node index.js revert &lt;commitId&gt;
            </div>
          </div>
        </aside>

        <main>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 16,
            }}
          >
            <h2 style={{ margin: 0, fontSize: "1.25rem" }}>
              {query ? `Search results for "${query}"` : "Explore Repositories"}
            </h2>
            <span className="muted" style={{ fontSize: "0.85rem" }}>
              {repos.length} repository(s)
            </span>
          </div>

          {error && <div className="error-box">{error}</div>}

          {loading ? (
            <div className="card muted">Loading repositories...</div>
          ) : repos.length === 0 ? (
            <div className="card muted">
              No repositories found.{" "}
              {user ? (
                <Link to="/new">Create a new repository</Link>
              ) : (
                <Link to="/auth">Sign in to create one</Link>
              )}
              .
            </div>
          ) : (
            <div className="repo-list">
              {repos.map((repo) => {
                const isStarred =
                  user &&
                  Array.isArray(repo.stars) &&
                  repo.stars.some((id) => id === user._id);

                return (
                  <div key={repo._id} className="repo-item">
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          flexWrap: "wrap",
                        }}
                      >
                        <Link
                          to={`/repo/${repo._id}`}
                          style={{ fontWeight: 600, fontSize: "1.05rem" }}
                        >
                          {repo.owner?.username || "user"} / {repo.name}
                        </Link>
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
                        <p
                          className="muted"
                          style={{ margin: "6px 0 0", fontSize: "0.9rem" }}
                        >
                          {repo.description}
                        </p>
                      )}

                      <div className="repo-meta">
                        <span>
                          <GitCommit size={13} />{" "}
                          {repo.commits?.length || 0} commits
                        </span>
                        <span>
                          <AlertCircle size={13} />{" "}
                          {repo.issues?.length || 0} issues
                        </span>
                        <span>
                          Updated{" "}
                          {new Date(repo.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleStar(repo._id)}
                      disabled={!user}
                      title={user ? "Toggle star" : "Sign in to star"}
                    >
                      <Star
                        size={14}
                        fill={isStarred ? "#e3b341" : "none"}
                        color={isStarred ? "#e3b341" : "currentColor"}
                      />
                      <span>{repo.stars?.length || 0}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
