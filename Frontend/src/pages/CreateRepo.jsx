import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function CreateRepo() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState(true);
  const [initReadme, setInitReadme] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!user) {
    return (
      <div className="container" style={{ maxWidth: 600 }}>
        <div className="card">Please sign in to create a repository.</div>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const repo = await api.createRepo({
        name,
        description,
        visibility,
        initReadme,
      });
      navigate(`/repo/${repo._id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <h1 style={{ fontSize: "1.4rem", marginBottom: 6 }}>
        Create a new repository
      </h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: 20 }}>
        A repository contains your project files, commit history, and issues.
      </p>

      <div className="card">
        {error && <div className="error-box">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Repository name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="my-awesome-repo"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Description (optional)</label>
            <input
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description of your repository"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Visibility</label>
            <div style={{ display: "flex", gap: 16 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="radio"
                  checked={visibility === true}
                  onChange={() => setVisibility(true)}
                />
                Public
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="radio"
                  checked={visibility === false}
                  onChange={() => setVisibility(false)}
                />
                Private
              </label>
            </div>
          </div>

          <div className="form-group">
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={initReadme}
                onChange={(e) => setInitReadme(e.target.checked)}
              />
              Initialize this repository with a README.md
            </label>
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "Creating..." : "Create Repository"}
          </button>
        </form>
      </div>
    </div>
  );
}
