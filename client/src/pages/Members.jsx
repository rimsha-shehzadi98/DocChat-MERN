// client/src/pages/Members.jsx -- who is in the company, their roles, and invitations

import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useOrg } from "../OrgContext";
import { useToast } from "../ToastContext";
import EmptyState from "../components/EmptyState";
import { UsersIcon, CopyIcon, MailIcon, TrashIcon } from "../components/Icons";

const daysLeft = (date) => Math.max(1, Math.ceil((new Date(date) - Date.now()) / 86_400_000));

export default function Members() {
  const { activeId, activeOrg } = useOrg();
  const toast = useToast();
  const isAdmin = activeOrg?.role === "admin";

  const [members, setMembers] = useState(null);     // null = loading
  const [invites, setInvites] = useState([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState(null);           // the link just created: { email, url }

  // Load people (everyone may see them) and pending invitations (admins only)
  useEffect(() => {
    let cancelled = false;
    setLink(null);
    api
      .listMembers()
      .then((list) => !cancelled && setMembers(list))
      .catch((err) => {
        if (!cancelled) {
          setMembers([]);
          toast(err.message, "error");
        }
      });
    if (isAdmin) {
      api
        .listInvites()
        .then((list) => !cancelled && setInvites(list))
        .catch(() => {});
    } else {
      setInvites([]);
    }
    return () => {
      cancelled = true;
    };
  }, [activeId, isAdmin, toast]);

  async function createInvite(inviteEmail, inviteRole) {
    setBusy(true);
    try {
      const made = await api.createInvite(inviteEmail, inviteRole);
      setLink({ email: made.email, url: made.link });
      setInvites((list) => [{ _id: made.id, email: made.email, role: made.role, expiresAt: made.expiresAt }, ...list.filter((i) => i.email !== made.email)]);
      setEmail("");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Link copied", "success");
    } catch {
      toast("Could not copy. Select the link and press Ctrl+C.", "error");
    }
  }

  async function handleRole(member, newRole) {
    try {
      await api.changeRole(member.userId, newRole);
      setMembers((list) => list.map((m) => (m.userId === member.userId ? { ...m, role: newRole } : m)));
      toast(`${member.name} is now ${newRole === "admin" ? "an admin" : "a member"}`, "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleRemove(member) {
    const leaving = member.isYou;
    const question = leaving ? `Leave ${activeOrg.name}? You will lose access to its documents.` : `Remove ${member.name} from ${activeOrg.name}? They lose access immediately.`;
    if (!window.confirm(question)) return;
    try {
      await api.removeMember(member.userId);
      if (leaving) {
        window.location.assign("/");              // reload so the company list is fresh
        return;
      }
      setMembers((list) => list.filter((m) => m.userId !== member.userId));
      toast(`${member.name} was removed`, "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleCancel(invite) {
    try {
      await api.cancelInvite(invite._id);
      setInvites((list) => list.filter((i) => i._id !== invite._id));
      if (link?.email === invite.email) setLink(null);
      toast("Invitation cancelled", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Members</h1>
          <p className="muted">
            People in {activeOrg?.name}. {isAdmin ? "Admins can invite people and manage roles." : "Only admins can invite or remove people."}
          </p>
        </div>
      </div>

      {isAdmin && (
        <div className="card invite-card">
          <h3>Invite someone</h3>
          <p className="muted">They get a private link that works only for their email address and expires in 7 days.</p>
          <form
            className="invite-form"
            onSubmit={(e) => {
              e.preventDefault();
              createInvite(email, role);
            }}
          >
            <input type="email" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
            <button className="btn btn-primary" disabled={busy}>
              <MailIcon size={18} /> {busy ? "Creating..." : "Create link"}
            </button>
          </form>

          {link && (
            <div className="link-box">
              <p>
                <strong>Send this link to {link.email}.</strong> It is shown only now, so copy it before leaving this page.
              </p>
              <div className="copy-row">
                <input readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label="Invitation link" />
                <button className="btn btn-primary" onClick={() => copy(link.url)}>
                  <CopyIcon size={18} /> Copy
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card people-card">
        <h3 className="section-title">People {members ? `(${members.length})` : ""}</h3>
        {members === null && (
          <div className="stack">
            <div className="skeleton" style={{ height: 56 }} />
            <div className="skeleton" style={{ height: 56 }} />
          </div>
        )}
        {members !== null && members.length === 0 && (
          <EmptyState icon={<UsersIcon size={30} />} title="No members found">
            Something went wrong loading the list.
          </EmptyState>
        )}
        {members !== null && members.length > 0 && (
          <ul className="people">
            {members.map((m) => (
              <li key={m.userId} className="person">
                <span className="avatar static">{m.name.charAt(0).toUpperCase()}</span>
                <div className="person-info">
                  <strong>
                    {m.name} {m.isYou && <span className="tag">You</span>}
                  </strong>
                  <span className="muted">{m.email}</span>
                </div>

                {isAdmin ? (
                  <select className="role-select" value={m.role} onChange={(e) => handleRole(m, e.target.value)} aria-label={`Role of ${m.name}`}>
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                ) : (
                  <span className="role-tag">{m.role}</span>
                )}

                {(isAdmin || m.isYou) && (
                  <button className="icon-btn danger-hover" onClick={() => handleRemove(m)} aria-label={m.isYou ? "Leave company" : `Remove ${m.name}`} title={m.isYou ? "Leave company" : "Remove"}>
                    <TrashIcon size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {isAdmin && invites.length > 0 && (
        <div className="card people-card">
          <h3 className="section-title">Waiting to join ({invites.length})</h3>
          <ul className="people">
            {invites.map((i) => (
              <li key={i._id} className="person">
                <span className="avatar static pending">
                  <MailIcon size={18} />
                </span>
                <div className="person-info">
                  <strong>{i.email}</strong>
                  <span className="muted">
                    Expires in {daysLeft(i.expiresAt)} {daysLeft(i.expiresAt) === 1 ? "day" : "days"}
                  </span>
                </div>
                <span className="role-tag">{i.role}</span>
                <button className="btn btn-ghost" onClick={() => createInvite(i.email, i.role)} disabled={busy} title="Create a fresh link (the old one stops working)">
                  New link
                </button>
                <button className="icon-btn danger-hover" onClick={() => handleCancel(i)} aria-label={`Cancel invitation for ${i.email}`}>
                  <TrashIcon size={18} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
