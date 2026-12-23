import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { User, Star, Globe, Lock } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function Profile() {
  const { id } = useParams();
  const { user, refreshProfile } = useAuth();
  const [profile, setProfile] = useState(null);
  const [bio, setBio] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isMe = user?._id === id;

  const load = async () => {
    setError("");
    try {
      const data = await api.getUserProfile(id);
      setProfile(data);
      setBio(data.bio || "");
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSaveBio = async (e) => {
    e.preventDefault();
    setMessage("");
    try {
      const updated = await api.updateUserProfile(id, { bio });
      setProfile((prev) => ({ ...prev, bio: updated.bio }));
      setEditing(false);
      setMessage("Profile updated.");
      refreshProfile();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleFollow = async () => {
    try {
      await api.toggleFollowUser(id);
      await refreshProfile();
    } catch (err) {
      setError(err.message);
    }
  };

  if (error) {
    return (
      <div className="container">
        <div className="error-box">{error}</div>
      </div>
    );
  }

  if (!profile) {
    return <div className="container muted">Loading profile...</div>;
  }

  const isFollowing =
    user &&
    Array.isArray(user.followedUsers) &&
    user.followedUsers.some((uid) => uid === id || uid?._id === id);

  return (
    <div className="container">
      {message && <div className="success-box">{message}</div>}

      <div className="dashboard-grid">
        <aside className="card">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                background: "var(--surface-elevated)",
                border: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <User size={24} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
                {profile.username}
              </h2>
              <div className="muted" style={{ fontSize: "0.85rem" }}>
                {profile.email}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            {editing ? (
              <form onSubmit={handleSaveBio}>
                <textarea
                  className="textarea"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell others about yourself"
                />
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setEditing(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p style={{ fontSize: "0.9rem", margin: "8px 0" }}>
                  {profile.bio || (
                    <span className="muted">No bio provided.</span>
                  )}
                </p>
                {isMe ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setEditing(true)}
                  >
                    Edit Bio
                  </button>
                ) : (
                  user && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handleFollow}
                    >
                      {isFollowing ? "Unfollow" : "Follow"}
                    </button>
                  )
                )}
              </>
            )}
          </div>
        </aside>

        <main style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section className="card">
            <h3 className="card-title">
              Repositories ({profile.repositories?.length || 0})
            </h3>
            {profile.repositories?.length ? (
              <div className="repo-list">
                {profile.repositories.map((repo) => (
                  <div key={repo._id} className="repo-item">
                    <div>
                      <Link
                        to={`/repo/${repo._id}`}
                        style={{ fontWeight: 600 }}
                      >
                        {repo.name}
                      </Link>
                      {repo.description && (
                        <p
                          className="muted"
                          style={{ margin: "4px 0 0", fontSize: "0.86rem" }}
                        >
                          {repo.description}
                        </p>
                      )}
                    </div>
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
                ))}
              </div>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                No repositories yet.
              </p>
            )}
          </section>

          <section className="card">
            <h3 className="card-title">
              Starred Repositories ({profile.starRepos?.length || 0})
            </h3>
            {profile.starRepos?.length ? (
              <div className="repo-list">
                {profile.starRepos.map((repo) => (
                  <div key={repo._id} className="repo-item">
                    <Link to={`/repo/${repo._id}`} style={{ fontWeight: 600 }}>
                      {repo.owner?.username || "user"} / {repo.name}
                    </Link>
                    <span className="badge">
                      <Star size={11} /> {repo.stars?.length || 0}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                No starred repositories.
              </p>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
