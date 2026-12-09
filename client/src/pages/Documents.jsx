// client/src/pages/Documents.jsx -- upload PDFs and see them listed with their status

import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useOrg } from "../OrgContext";
import { useAuth } from "../AuthContext";
import { useToast } from "../ToastContext";
import { useDocViewer } from "../useDocViewer";
import DropZone from "../components/DropZone";
import StatusBadge from "../components/StatusBadge";
import EmptyState from "../components/EmptyState";
import { FileIcon, TrashIcon, ExternalIcon, RetryIcon } from "../components/Icons";

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Documents() {
  const { activeId, activeOrg } = useOrg();
  const { user } = useAuth();
  const toast = useToast();
  // Admins can delete anything; everyone else only their own uploads (the server enforces the same rule)
  const canDelete = (d) => activeOrg?.role === "admin" || String(d.uploadedBy) === String(user.id);
  const [docs, setDocs] = useState(null);          // null = loading
  const [uploading, setUploading] = useState(false);
  const { openDoc, openingId, viewerElement } = useDocViewer();

  // Load this company's documents; reload when the company changes
  useEffect(() => {
    let cancelled = false;
    api
      .listDocuments()
      .then((list) => !cancelled && setDocs(list))
      .catch((err) => {
        if (!cancelled) {
          setDocs([]);
          toast(err.message, "error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, toast]);

  // While any document is still waiting or being processed, ask the server for fresh statuses every 2 seconds.
  // When everything is ready (or failed) this stops by itself.
  const hasActive = docs?.some((d) => d.status === "uploaded" || d.status === "processing");
  useEffect(() => {
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      api.listDocuments().then(setDocs).catch(() => {});   // a failed refresh is fine, the next one will try again
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasActive]);

  async function handleRetry(doc) {
    try {
      const fresh = await api.retryDocument(doc._id);
      setDocs((list) => list.map((d) => (d._id === fresh._id ? fresh : d)));
      toast("Trying again...", "info");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  // Upload the chosen files one after another
  async function handleFiles(files) {
    setUploading(true);
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith(".pdf")) {
        toast(`${file.name} is not a PDF`, "error");
        continue;
      }
      try {
        const doc = await api.uploadDocument(file);
        setDocs((list) => [doc, ...(list || [])]);
        toast(`${file.name} uploaded`, "success");
      } catch (err) {
        toast(`${file.name}: ${err.message}`, "error");
      }
    }
    setUploading(false);
  }

  async function handleDelete(doc) {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    try {
      await api.deleteDocument(doc._id);
      setDocs((list) => list.filter((d) => d._id !== doc._id));
      toast("Document deleted", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Documents</h1>
          <p className="muted">PDFs uploaded to {activeOrg?.name}. Only its members can see them.</p>
        </div>
      </div>

      <DropZone onFiles={handleFiles} busy={uploading} />

      <div className="card docs-card">
        {docs === null && (
          <div className="stack">
            <div className="skeleton" style={{ height: 56 }} />
            <div className="skeleton" style={{ height: 56 }} />
          </div>
        )}

        {docs !== null && docs.length === 0 && (
          <EmptyState icon={<FileIcon size={30} />} title="No documents yet">
            Upload your first PDF above. Each file will show a status as it is prepared for questions.
          </EmptyState>
        )}

        {docs !== null && docs.length > 0 && (
          <ul className="doc-list">
            {docs.map((d) => (
              <li key={d._id} className="doc-row">
                <button className="doc-open" onClick={() => openDoc(d._id, d.title)} title="Open PDF">
                  <span className="doc-icon">
                    <FileIcon size={22} />
                  </span>
                  <span className="doc-info">
                    <strong className="doc-title">{d.title}</strong>
                    <span className="muted">
                      {formatSize(d.size)} · {new Date(d.createdAt).toLocaleDateString()}
                      {d.pageCount ? ` · ${d.pageCount} ${d.pageCount === 1 ? "page" : "pages"}` : ""}
                      {d.chunkCount ? ` · ${d.chunkCount} searchable pieces` : ""}
                    </span>
                  </span>
                </button>
                <StatusBadge status={d.status} title={d.errorMessage} />
                {d.status === "failed" && (
                  <button className="icon-btn" onClick={() => handleRetry(d)} aria-label={`Retry ${d.title}`} title="Try again">
                    <RetryIcon size={18} />
                  </button>
                )}
                <button
                  className="icon-btn"
                  onClick={() => openDoc(d._id, d.title)}
                  disabled={openingId === d._id}
                  aria-label={`Open ${d.title}`}
                  title="Open PDF"
                >
                  {openingId === d._id ? <span className="spinner small" /> : <ExternalIcon size={18} />}
                </button>
                {canDelete(d) && (
                  <button className="icon-btn danger-hover" onClick={() => handleDelete(d)} aria-label={`Delete ${d.title}`}>
                    <TrashIcon size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {viewerElement}
    </>
  );
}
