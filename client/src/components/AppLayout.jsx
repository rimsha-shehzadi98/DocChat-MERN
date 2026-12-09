// client/src/components/AppLayout.jsx
// The frame around every logged-in page: top bar, sidebar, and the page content.

import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useOrg } from "../OrgContext";
import OrgSwitcher from "./OrgSwitcher";
import ThemeToggle from "./ThemeToggle";
import UserMenu from "./UserMenu";
import Onboarding from "./Onboarding";
import { Logo, FileIcon, ChatIcon, NoteIcon, MenuIcon, SearchIcon, UsersIcon } from "./Icons";

const NAV = [
  { to: "/documents", label: "Documents", icon: FileIcon },
  { to: "/search", label: "Search", icon: SearchIcon },
  { to: "/chat", label: "Chat", icon: ChatIcon },
  { to: "/members", label: "Members", icon: UsersIcon },
  { to: "/notes", label: "Notes", icon: NoteIcon, tag: "practice" },
];

export default function AppLayout() {
  const { orgs, error } = useOrg();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false); // sidebar drawer on small screens

  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setMenuOpen((o) => !o)} aria-label="Open menu">
          <MenuIcon />
        </button>
        <div className="brand">
          <Logo />
          <span>DocChat</span>
        </div>
        <div className="spacer" />
        <OrgSwitcher />
        <ThemeToggle />
        <UserMenu />
      </header>

      <aside className={`sidebar${menuOpen ? " open" : ""}`}>
        <nav>
          {NAV.map(({ to, label, icon: Icon, tag }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={20} />
              <span>{label}</span>
              {tag && <span className="role-tag">{tag}</span>}
            </NavLink>
          ))}
        </nav>
        <p className="sidebar-foot muted">DocChat · learning build</p>
      </aside>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}

      <main className="content">
        {/* key={pathname} makes React replace this box on every page change, which replays the fade-in */}
        <div className="page" key={location.pathname}>
          {error && <div className="banner error-banner">{error}</div>}
          {orgs === null && !error && <PageSkeleton />}
          {orgs !== null && orgs.length === 0 && <Onboarding />}
          {orgs !== null && orgs.length > 0 && <Outlet />}
        </div>
      </main>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="stack">
      <div className="skeleton" style={{ height: 34, width: "40%" }} />
      <div className="skeleton" style={{ height: 120 }} />
      <div className="skeleton" style={{ height: 120 }} />
    </div>
  );
}
