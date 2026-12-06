// client/src/components/UserMenu.jsx -- avatar button with a dropdown (name, email, log out)

import { useRef, useState } from "react";
import { useAuth } from "../AuthContext";
import { useOutsideClose } from "../hooks";
import { LogoutIcon } from "./Icons";

export default function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutsideClose(ref, open, () => setOpen(false));

  const initial = (user.name || user.email || "?").trim().charAt(0).toUpperCase();

  return (
    <div className="menu-wrap" ref={ref}>
      <button className="avatar" onClick={() => setOpen((o) => !o)} aria-label="Account menu" aria-expanded={open}>
        {initial}
      </button>
      {open && (
        <div className="dropdown right" role="menu">
          <div className="dropdown-head">
            <strong>{user.name}</strong>
            <span className="muted">{user.email}</span>
          </div>
          <button className="dropdown-item danger" onClick={logout} role="menuitem">
            <LogoutIcon size={18} /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
