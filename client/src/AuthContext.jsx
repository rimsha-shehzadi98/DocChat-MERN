// client/src/AuthContext.jsx
// Holds "who is logged in" so every page can read it, instead of passing it around by hand.

import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, saveToken, clearToken } from "./api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true while we check an existing token

  // When the app first opens: if a token is saved, ask Express who it belongs to
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then((u) => setUser({ ...u, id: u.id || u._id }))   // /me names it _id, login names it id: use one name everywhere
      .catch(() => clearToken())   // token expired or fake: forget it
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const data = await api.login(email, password);
    saveToken(data.token);
    setUser(data.user);
  }

  async function register(name, email, password) {
    const data = await api.register(name, email, password);
    saveToken(data.token);
    setUser(data.user);
  }

  function logout() {
    clearToken();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Any component can call useAuth() to get { user, login, logout, ... }
export function useAuth() {
  return useContext(AuthContext);
}
