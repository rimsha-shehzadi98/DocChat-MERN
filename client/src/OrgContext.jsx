// client/src/OrgContext.jsx
// Which companies do I belong to, and which one am I working in right now?
// Only used while logged in, so it loads the list once when the app frame opens.

import { createContext, useContext, useEffect, useState } from "react";
import { api, getOrgId, saveOrgId } from "./api/client";

const OrgContext = createContext(null);

export function OrgProvider({ children }) {
  const [orgs, setOrgs] = useState(null);        // null = still loading
  const [activeId, setActiveId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .listOrgs()
      .then((list) => {
        if (cancelled) return;
        setOrgs(list);
        // Start in the company I used last time, otherwise the first one
        const start = list.find((o) => o.id === getOrgId()) || list[0];
        if (start) {
          saveOrgId(start.id);
          setActiveId(start.id);
        }
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, []);

  // Remember the choice; api/client.js then sends it with every request
  function choose(id) {
    saveOrgId(id);
    setActiveId(id);
  }

  async function createOrg(name) {
    const org = await api.createOrg(name);
    setOrgs((list) => [...(list || []), org]);
    choose(org.id);
    return org;
  }

  const activeOrg = orgs ? orgs.find((o) => o.id === activeId) || null : null;

  return (
    <OrgContext.Provider value={{ orgs, activeId, activeOrg, error, choose, createOrg }}>
      {children}
    </OrgContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOrg() {
  return useContext(OrgContext);
}
