// client/src/components/OrgSwitcher.jsx
// Top-bar dropdown: shows the active company, lets you switch or create another.

import { useRef, useState } from "react";
import { useOrg } from "../OrgContext";
import { useToast } from "../ToastContext";
import { useOutsideClose } from "../hooks";
import { BuildingIcon, ChevronIcon, CheckIcon, PlusIcon } from "./Icons";

export default function OrgSwitcher() {
  const { orgs, activeId, activeOrg, choose, createOrg } = useOrg();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useOutsideClose(ref, open, () => setOpen(false));

  if (!orgs || orgs.length === 0) return null;   // first-time users create a company on the welcome screen

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const org = await createOrg(name);
      toast(`Switched to ${org.name}`, "success");
      setName("");
      setOpen(false);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="menu-wrap" ref={ref}>
      <button className="org-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <BuildingIcon size={18} />
        <span className="org-name">{activeOrg ? activeOrg.name : "Choose company"}</span>
        <ChevronIcon size={16} className={`chev${open ? " flip" : ""}`} />
      </button>

      {open && (
        <div className="dropdown" role="menu">
          <p className="dropdown-label">Your companies</p>
          {orgs.map((o) => (
            <button
              key={o.id}
              className={`dropdown-item${o.id === activeId ? " selected" : ""}`}
              onClick={() => {
                choose(o.id);
                setOpen(false);
              }}
              role="menuitem"
            >
              <span className="org-dot">{o.name.charAt(0).toUpperCase()}</span>
              <span className="grow">{o.name}</span>
              <span className="role-tag">{o.role}</span>
              {o.id === activeId && <CheckIcon size={16} />}
            </button>
          ))}

          <form className="dropdown-form" onSubmit={handleCreate}>
            <input placeholder="New company name" value={name} onChange={(e) => setName(e.target.value)} required />
            <button className="btn btn-primary btn-icon" disabled={busy} aria-label="Create company">
              <PlusIcon size={18} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
