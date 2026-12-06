// client/src/components/AuthShell.jsx -- the centred card used by Login and Register

import ThemeToggle from "./ThemeToggle";
import { Logo } from "./Icons";

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <div className="auth-bg" aria-hidden="true">
        <span className="blob b1" />
        <span className="blob b2" />
      </div>
      <div className="auth-theme">
        <ThemeToggle />
      </div>

      <div className="auth-card card">
        <div className="auth-brand">
          <Logo size={44} />
          <span>DocChat</span>
        </div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
        <p className="auth-footer">{footer}</p>
      </div>
    </div>
  );
}
