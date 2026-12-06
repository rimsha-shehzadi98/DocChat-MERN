// client/src/components/OrgPicker.jsx
// Choose which company you are working in, or create a new one.

import { useState } from "react";
import { api } from "../api/client";

export default function OrgPicker({ orgs, activeId, onChoose, onCreated }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(orgs.length === 0); // no companies yet: show the form

  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    try {
      const org = await api.createOrg(name);
      setName("");
      setCreating(false);
      onCreated(org);              // tell the parent so it can switch to the new company
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="org-picker">
      {orgs.length > 0 && (
        <label>
          Company
          <select value={activeId || ""} onChange={(e) => onChoose(e.target.value)}>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.role})
              </option>
            ))}
          </select>
        </label>
      )}

      {creating ? (
        <form onSubmit={handleCreate} className="row">
          <input
            placeholder="New company name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <button>Create</button>
        </form>
      ) : (
        <button type="button" className="secondary" onClick={() => setCreating(true)}>
          + New company
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
