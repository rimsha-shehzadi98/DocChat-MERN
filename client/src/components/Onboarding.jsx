// client/src/components/Onboarding.jsx
// Shown instead of the pages when the user has no company yet.

import { useState } from "react";
import { useAuth } from "../AuthContext";
import { useOrg } from "../OrgContext";
import { useToast } from "../ToastContext";
import { BuildingIcon } from "./Icons";

export default function Onboarding() {
  const { user } = useAuth();
  const { createOrg } = useOrg();
  const toast = useToast();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const org = await createOrg(name);
      toast(`${org.name} is ready`, "success");
    } catch (err) {
      toast(err.message, "error");
      setBusy(false);
    }
  }

  return (
    <div className="onboarding card">
      <div className="empty-icon pulse">
        <BuildingIcon size={30} />
      </div>
      <h1>Welcome, {user.name.split(" ")[0]}</h1>
      <p className="muted">
        Let&apos;s set up your company. Everything you upload stays private to it, and only its members can see it.
      </p>
      <form onSubmit={handleSubmit} className="stack">
        <label className="field">
          <span>Company name</span>
          <input placeholder="e.g. Acme Inc." value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Creating..." : "Create company"}
        </button>
      </form>
    </div>
  );
}
