// client/src/components/Notes.jsx
// A tiny notes list that belongs to the active company. Used to prove companies are separate.

import { useEffect, useState } from "react";
import { api } from "../api/client";

export default function Notes({ orgId }) {
  const [notes, setNotes] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  // Reload whenever the user switches company
  useEffect(() => {
    let cancelled = false;
    api
      .listNotes()
      .then((data) => {
        if (!cancelled) {
          setNotes(data);
          setError("");
        }
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;          // ignore a slow answer that arrives after we switched
    };
  }, [orgId]);

  async function handleAdd(e) {
    e.preventDefault();
    setError("");
    try {
      const note = await api.createNote(text);
      setNotes((list) => [...list, note]);
      setText("");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    setError("");
    try {
      await api.deleteNote(id);
      setNotes((list) => list.filter((n) => n._id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h2>Notes</h2>
      <form onSubmit={handleAdd} className="row">
        <input placeholder="Write a note" value={text} onChange={(e) => setText(e.target.value)} required />
        <button>Add</button>
      </form>
      {error && <p className="error">{error}</p>}
      <ul className="notes">
        {notes.map((n) => (
          <li key={n._id}>
            <span>{n.text}</span>
            <button className="secondary" onClick={() => handleDelete(n._id)}>
              Delete
            </button>
          </li>
        ))}
        {notes.length === 0 && <li className="muted">No notes in this company yet.</li>}
      </ul>
    </div>
  );
}
