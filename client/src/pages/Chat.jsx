// client/src/pages/Chat.jsx
// Ask questions about your documents. Answers stream in word by word, with citations you can click.

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { useOrg } from "../OrgContext";
import { useToast } from "../ToastContext";
import { useDocViewer } from "../useDocViewer";
import Answer from "../components/Answer";
import { ChatIcon, FileIcon, SendIcon, StopIcon, TrashIcon, RetryIcon } from "../components/Icons";

const SUGGESTIONS = [
  "What are the due dates mentioned in my documents?",
  "What skills or qualifications are listed?",
  "How much is owed, and to whom?",
];

let nextId = 1;
const newId = () => `local-${nextId++}`;

// A saved message from the server -> the shape this page uses
const fromSaved = (m) => ({
  id: m._id,
  question: m.question,
  answer: m.answer,
  notFound: m.notFound,
  sources: m.sources || [],
  cited: m.cited || [],
  status: "done",
});

export default function Chat() {
  const { activeId, activeOrg } = useOrg();
  const toast = useToast();
  const { openDoc, viewerElement } = useDocViewer();

  const [messages, setMessages] = useState(null);   // null = loading history
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abortRef = useRef(null);
  const bottomRef = useRef(null);

  // Load the saved conversation for this company
  useEffect(() => {
    let cancelled = false;
    abortRef.current?.abort();                      // a switch of company cancels any answer still being written
    api
      .chatHistory()
      .then((list) => !cancelled && setMessages(list.map(fromSaved)))
      .catch(() => !cancelled && setMessages([]));
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  // Keep the newest message in view while the answer grows
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const update = useCallback((id, changes) => {
    setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...(typeof changes === "function" ? changes(m) : changes) } : m)));
  }, []);

  async function ask(question) {
    const text = question.trim();
    if (!text || busy) return;

    // The earlier answered turns, so follow-up questions make sense ("and her email?")
    const history = messages
      .filter((m) => m.status === "done" && m.answer)
      .slice(-3)
      .flatMap((m) => [{ role: "user", text: m.question }, { role: "assistant", text: m.answer }]);

    const id = newId();
    setMessages((list) => [...list, { id, question: text, answer: "", sources: [], cited: [], notFound: false, status: "streaming", step: "searching" }]);
    setInput("");
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await api.chat(
        text,
        history,
        {
          status: ({ step }) => update(id, { step }),
          sources: (sources) => update(id, { sources }),
          token: ({ text: piece }) => update(id, (m) => ({ answer: m.answer + piece })),
          done: ({ notFound, cited }) => update(id, { status: "done", notFound, cited }),
          error: ({ message }) => update(id, { status: "error", error: message }),
        },
        controller.signal
      );
      update(id, (m) => (m.status === "streaming" ? { status: "done" } : {}));
    } catch (err) {
      if (err.name === "AbortError") {
        update(id, (m) => ({ status: "done", stopped: true, answer: m.answer }));
      } else {
        update(id, { status: "error", error: err.message });
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  function handleKey(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();                            // Enter sends, Shift+Enter adds a new line
      ask(input);
    }
  }

  async function handleClear() {
    if (!window.confirm("Clear this conversation?")) return;
    try {
      await api.clearChatHistory();
      setMessages([]);
    } catch (err) {
      toast(err.message, "error");
    }
  }

  const openSource = (s) => openDoc(s.documentId, s.title, s.page);
  const empty = messages !== null && messages.length === 0;

  return (
    <div className="chat-page">
      <div className="page-head">
        <div>
          <h1>Chat</h1>
          <p className="muted">Answers come only from {activeOrg?.name}&apos;s documents, with the page they came from.</p>
        </div>
        {messages?.length > 0 && (
          <button className="btn btn-ghost" onClick={handleClear} disabled={busy}>
            <TrashIcon size={16} /> Clear
          </button>
        )}
      </div>

      <div className="chat-box">
        <div className="chat-scroll">
          {messages === null && (
            <div className="stack">
              <div className="skeleton" style={{ height: 48, width: "55%", marginLeft: "auto" }} />
              <div className="skeleton" style={{ height: 90, width: "75%" }} />
            </div>
          )}

          {empty && (
            <div className="chat-empty">
              <div className="empty-icon pulse">
                <ChatIcon size={30} />
              </div>
              <h3>Ask about your documents</h3>
              <p className="muted">Upload PDFs on the Documents page, wait for Ready, then ask in plain words.</p>
              <div className="suggestions">
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="suggestion" onClick={() => ask(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages?.map((m) => (
            <div key={m.id} className="turn">
              <div className="bubble bubble-user">{m.question}</div>

              <div className="bubble bubble-ai">
                {m.status === "streaming" && !m.answer && (
                  <span className="thinking">
                    <span className="dots"><i /><i /><i /></span>
                    {m.step === "answering" ? "Writing the answer..." : "Searching your documents..."}
                  </span>
                )}

                {m.answer && <Answer text={m.answer} sources={m.sources} onOpen={openSource} />}
                {m.status === "streaming" && m.answer && <span className="caret" />}
                {m.stopped && <p className="muted">Stopped.</p>}

                {m.notFound && (
                  <div className="notfound">
                    <strong>I couldn&apos;t find that in your documents.</strong>
                    <span className="muted">
                      Try different words, or check on the Documents page that the file you expect shows Ready.
                    </span>
                  </div>
                )}

                {m.status === "error" && (
                  <div className="banner error-banner chat-error">
                    <span>{m.error}</span>
                    <button className="btn btn-ghost" onClick={() => ask(m.question)} disabled={busy}>
                      <RetryIcon size={16} /> Try again
                    </button>
                  </div>
                )}

                {m.status === "done" && !m.notFound && m.answer && (
                  <div className="sources">
                    {(m.cited.length ? m.sources.filter((s) => m.cited.includes(s.n)) : m.sources).map((s) => (
                      <button key={s.n} className="source-chip" onClick={() => openSource(s)} title={s.snippet}>
                        <FileIcon size={14} />
                        <span className="source-name">{s.title}</span>
                        <span className="role-tag">page {s.page}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form
          className="chat-compose"
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Ask a question about your documents..."
            rows={1}
            maxLength={500}
            aria-label="Your question"
          />
          {busy ? (
            <button type="button" className="btn btn-primary btn-icon" onClick={() => abortRef.current?.abort()} aria-label="Stop">
              <StopIcon size={18} />
            </button>
          ) : (
            <button className="btn btn-primary btn-icon" disabled={!input.trim()} aria-label="Send">
              <SendIcon size={18} />
            </button>
          )}
        </form>
      </div>

      {viewerElement}
    </div>
  );
}
