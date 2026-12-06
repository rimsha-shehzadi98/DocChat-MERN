// client/src/pages/Notes.jsx
// Practice page that proves companies are separate. It will be removed once documents work.

import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useOrg } from "../OrgContext";
import { useToast } from "../ToastContext";
import EmptyState from "../components/EmptyState";
import { NoteIcon, TrashIcon, PlusIcon } from "../components/Icons";

export default function Notes() {
  const { activeId, activeOrg } = useOrg();
  const toast = useToast();
  const [notes, setNotes] = useState(null);        // null = loading
  const [text, setText] = useState("");

  // Reload whenever the user switches company
  useEffect(() => {
    let cancelled = false;
    api
      .listNotes()
      .then((data) => !cancelled && setNotes(data))
      .catch((err) => {
        if (!cancelled) {
          setNotes([]);
          toast(err.message, "error");
        }
      });
    return () => {
      cancelled = true;          // ignore a slow answer that arrives after we switched
    };
  }, [activeId, toast]);

  async function handleAdd(e) {
    e.preventDefault();
    try {
      const note = await api.createNote(text);
      setNotes((list) => [...(list || []), note]);
      setText("");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleDelete(id) {
    try {
      await api.deleteNote(id);
      setNotes((list) => list.filter((n) => n._id !== id));
      toast("Note deleted", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Notes</h1>
          <p className="muted">
            Notes in {activeOrg?.name}. Switch company in the top bar: each one has its own list.
          </p>
        </div>
      </div>

      <div className="card">
        <form onSubmit={handleAdd} className="row">
          <input placeholder="Write a note..." value={text} onChange={(e) => setText(e.target.value)} required />
          <button className="btn btn-primary">
            <PlusIcon size={18} /> Add
          </button>
        </form>

        {notes === null && (
          <div className="stack list-gap">
            <div className="skeleton" style={{ height: 46 }} />
            <div className="skeleton" style={{ height: 46 }} />
          </div>
        )}

        {notes !== null && notes.length === 0 && (
          <EmptyState icon={<NoteIcon size={30} />} title="No notes yet">
            Add one above. It will only exist in {activeOrg?.name}.
          </EmptyState>
        )}

        {notes !== null && notes.length > 0 && (
          <ul className="list">
            {notes.map((n) => (
              <li key={n._id} className="list-item">
                <span>{n.text}</span>
                <button className="icon-btn danger-hover" onClick={() => handleDelete(n._id)} aria-label="Delete note">
                  <TrashIcon size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
