import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("repox_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem("repox_token"));

  const saveSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem("repox_token", nextToken);
    localStorage.setItem("repox_user", JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("repox_token");
    localStorage.removeItem("repox_user");
    setToken(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user?._id) return null;
    try {
      const fresh = await api.getUserProfile(user._id);
      localStorage.setItem("repox_user", JSON.stringify(fresh));
      setUser(fresh);
      return fresh;
    } catch {
      return null;
    }
  }, [user?._id]);

  useEffect(() => {
    if (token && user?._id) {
      refreshProfile();
    }
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = async (identifier, password) => {
    const data = await api.login({ identifier, password });
    saveSession(data.token, data.user);
    return data.user;
  };

  const signup = async (username, email, password, bio = "") => {
    const data = await api.signup({ username, email, password, bio });
    saveSession(data.token, data.user);
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{ user, token, login, signup, logout, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
