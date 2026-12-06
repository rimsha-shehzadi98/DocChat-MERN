// client/src/pages/Home.jsx -- only visible when logged in

import { useEffect, useState } from "react";
import { useAuth } from "../AuthContext";
import { api, getOrgId, saveOrgId } from "../api/client";
import OrgPicker from "../components/OrgPicker";
import Notes from "../components/Notes";

export default function Home() {
  const { user, logout } = useAuth();
  const [orgs, setOrgs] = useState(null);       // null = still loading
  const [activeId, setActiveId] = useState(null);
  const [error, setError] = useState("");

  // Load my companies once, then pick the one I used last time (or the first)
  useEffect(() => {
    api
      .listOrgs()
      .then((list) => {
        setOrgs(list);
        const saved = getOrgId();
        const start = list.find((o) => o.id === saved) || list[0];
        if (start) choose(start.id);
      })
      .catch((err) => setError(err.message));
  }, []);

  // Remember the choice. api/client.js then sends it with every request.
  function choose(id) {
    saveOrgId(id);
    setActiveId(id);
  }

  function handleCreated(org) {
    setOrgs((list) => [...(list || []), org]);
    choose(org.id);
  }

  return (
    <div className="card wide">
      <div className="topbar">
        <div>
          <h1>Welcome, {user.name}</h1>
          <p className="muted">{user.email}</p>
        </div>
        <button className="secondary" onClick={logout}>
          Log out
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {orgs === null && !error && <p className="muted">Loading your companies...</p>}

      {orgs !== null && (
        <>
          <OrgPicker orgs={orgs} activeId={activeId} onChoose={choose} onCreated={handleCreated} />
          {activeId ? <Notes orgId={activeId} /> : <p className="muted">Create a company to get started.</p>}
        </>
      )}
    </div>
  );
}
