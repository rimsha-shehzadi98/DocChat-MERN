// client/src/pages/Search.jsx
// Type a question, see the best matching pieces of your documents. Click one to open the PDF at that page.
// (Stage 8 adds a written answer on top of these same results.)

import { useState } from "react";
import { api } from "../api/client";
import { useOrg } from "../OrgContext";
import { useToast } from "../ToastContext";
import { useDocViewer } from "../useDocViewer";
import EmptyState from "../components/EmptyState";
import { SearchIcon, FileIcon } from "../components/Icons";

export default function Search() {
  const { activeOrg } = useOrg();
  const toast = useToast();
  const { openDoc, openingId, viewerElement } = useDocViewer();

  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");          // the question the results below belong to
  const [results, setResults] = useState(null);    // null = nothing searched yet
  const [busy, setBusy] = useState(false);

  async function handleSearch(e) {
    e.preventDefault();
    const text = query.trim();
    if (!text) return;
    setBusy(true);
    try {
      const data = await api.search(text);
      setResults(data.results);
      setAsked(text);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Search</h1>
          <p className="muted">Ask in plain words. Results come only from {activeOrg?.name}&apos;s documents.</p>
        </div>
      </div>

      <form className="search-bar" onSubmit={handleSearch}>
        <SearchIcon size={20} />
        <input
          placeholder="e.g. How many sick days do contractors get?"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={500}
          autoFocus
        />
        <button className="btn btn-primary" disabled={busy || !query.trim()}>
          {busy ? "Searching..." : "Search"}
        </button>
      </form>

      {busy && results === null && (
        <div className="stack list-gap">
          <div className="skeleton" style={{ height: 110 }} />
          <div className="skeleton" style={{ height: 110 }} />
        </div>
      )}

      {results === null && !busy && (
        <div className="card">
          <EmptyState icon={<SearchIcon size={30} />} title="Ask about your documents">
            Search finds passages by <strong>meaning</strong>, not exact words, so &quot;money back&quot; can find a
            paragraph about refunds.
          </EmptyState>
        </div>
      )}

      {results !== null && results.length === 0 && (
        <div className="card">
          <EmptyState icon={<FileIcon size={30} />} title="Nothing found">
            No passages matched &quot;{asked}&quot;. Make sure your documents show <strong>Ready</strong> on the
            Documents page.
          </EmptyState>
        </div>
      )}

      {results !== null && results.length > 0 && (
        <>
          <p className="muted result-count">
            {results.length} best {results.length === 1 ? "match" : "matches"} for &quot;{asked}&quot;
          </p>
          <ul className="results">
            {results.map((r, i) => (
              <li key={r.chunkId} className="result" style={{ animationDelay: `${i * 60}ms` }}>
                <button
                  className="result-body"
                  onClick={() => openDoc(r.documentId, r.title, r.page)}
                  disabled={openingId === r.documentId}
                  title="Open this page"
                >
                  <span className="result-head">
                    <span className="result-file">
                      <FileIcon size={16} /> {r.title}
                    </span>
                    <span className="role-tag">page {r.page}</span>
                    {i === 0 && <span className="tag tag-best">Best match</span>}
                    {r.matchedBy.includes("words") && (
                      <span className="tag" title="Your words appear in this passage">exact words</span>
                    )}
                    {r.matchedBy.includes("meaning") && (
                      <span className="tag" title="This passage means something similar to your question">similar meaning</span>
                    )}
                  </span>
                  <span className="result-text">{r.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {viewerElement}
    </>
  );
}
