import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GitBranch, Plus, Search, LogOut, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(query.trim() ? `/?q=${encodeURIComponent(query.trim())}` : "/");
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="navbar-left">
          <Link to="/" className="brand">
            <GitBranch size={20} className="brand-icon" />
            <span>RepoX</span>
          </Link>

          <form onSubmit={handleSearch} className="nav-search">
            <Search size={15} className="nav-search-icon" />
            <input
              type="text"
              placeholder="Search repositories..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
        </div>

        <nav className="navbar-right">
          {user ? (
            <>
              <Link to="/new" className="btn btn-primary btn-sm">
                <Plus size={15} />
                <span>New Repo</span>
              </Link>
              <Link to={`/profile/${user._id}`} className="nav-user">
                <User size={16} />
                <span>{user.username}</span>
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  logout();
                  navigate("/auth");
                }}
                title="Sign out"
              >
                <LogOut size={15} />
              </button>
            </>
          ) : (
            <Link to="/auth" className="btn btn-primary btn-sm">
              Sign in / Sign up
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
