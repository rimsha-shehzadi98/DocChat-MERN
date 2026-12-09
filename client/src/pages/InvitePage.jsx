// client/src/pages/InvitePage.jsx -- what an invited person sees when they open their link: /invite/<secret>
// This page is public (no login needed to LOOK), but accepting needs an account with the invited email.

import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, saveOrgId } from "../api/client";
import { useAuth } from "../AuthContext";
import { useToast } from "../ToastContext";
import { withNext } from "../nav";
import AuthShell from "../components/AuthShell";

export default function InvitePage() {
  const { token } = useParams();
  const { user, loading, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [info, setInfo] = useState(null);
  const [problem, setProblem] = useState("");
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .invitationInfo(token)
      .then((data) => !cancelled && setInfo(data))
      .catch((err) => !cancelled && setProblem(err.message));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const here = `/invite/${token}`;

  async function accept() {
    setAccepting(true);
    try {
      const org = await api.acceptInvitation(token);
      saveOrgId(org.id);                                    // open straight into the new company
      toast(`Welcome to ${org.name}`, "success");
      window.location.assign("/documents");                 // a full reload, so every list is fresh
    } catch (err) {
      toast(err.message, "error");
      setAccepting(false);
    }
  }

  function switchAccount() {
    logout();
    navigate(withNext("/login", here, info.email));
  }

  // 1. Something is wrong with the link
  if (problem) {
    return (
      <AuthShell title="Invitation problem" subtitle={problem} footer={<Link to="/">Go to DocChat</Link>}>
        <p className="muted">If you think this is a mistake, ask the person who invited you to send a new link.</p>
      </AuthShell>
    );
  }

  // 2. Still loading
  if (!info || loading) {
    return (
      <div className="boot">
        <span className="spinner" />
      </div>
    );
  }

  const title = `Join ${info.orgName}`;
  const subtitle = `${info.invitedBy} invited you to join as ${info.role === "admin" ? "an admin" : "a member"}.`;

  // 3. Not logged in: choose to create an account or log in. The email is carried along.
  if (!user) {
    return (
      <AuthShell title={title} subtitle={subtitle} footer="This invitation is only for the email address below.">
        <div className="stack">
          <p className="invite-email">{info.email}</p>
          <Link className="btn btn-primary" to={withNext("/register", here, info.email)}>
            Create an account
          </Link>
          <Link className="btn btn-ghost" to={withNext("/login", here, info.email)}>
            I already have an account
          </Link>
        </div>
      </AuthShell>
    );
  }

  // 4. Logged in as someone else
  if (user.email.toLowerCase() !== info.email.toLowerCase()) {
    return (
      <AuthShell title={title} subtitle="This invitation is for a different account." footer="">
        <div className="stack">
          <p>
            It was sent to <strong>{info.email}</strong>, but you are logged in as <strong>{user.email}</strong>.
          </p>
          <button className="btn btn-primary" onClick={switchAccount}>
            Log out and use {info.email}
          </button>
          <Link className="btn btn-ghost" to="/">
            Stay as {user.name}
          </Link>
        </div>
      </AuthShell>
    );
  }

  // 5. The right person: accept
  return (
    <AuthShell title={title} subtitle={subtitle} footer="">
      <div className="stack">
        <p className="muted">You will be able to see this company&apos;s documents and ask questions about them.</p>
        <button className="btn btn-primary" onClick={accept} disabled={accepting}>
          {accepting ? "Joining..." : `Join ${info.orgName}`}
        </button>
      </div>
    </AuthShell>
  );
}
