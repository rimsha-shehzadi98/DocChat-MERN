// client/src/pages/Login.jsx

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { useToast } from "../ToastContext";
import AuthShell from "../components/AuthShell";

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  // Each form field is a piece of "state". React re-draws the page when state changes.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();            // stop the browser from reloading the page
    setBusy(true);
    try {
      await login(email, password);
      navigate("/");               // success: go to the app
    } catch (err) {
      toast(err.message, "error"); // e.g. "wrong email or password"
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to ask questions about your company's documents."
      footer={
        <>
          No account? <Link to="/register">Create one</Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="stack">
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Logging in..." : "Log in"}
        </button>
      </form>
    </AuthShell>
  );
}
