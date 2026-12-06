// client/src/pages/Documents.jsx -- upload PDFs and see them listed with their status

import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useOrg } from "../OrgContext";
import { useToast } from "../ToastContext";
import DropZone from "../components/DropZone";
import StatusBadge from "../components/StatusBadge";
import EmptyState from "../components/EmptyState";
import { FileIcon, TrashIcon, ExternalIcon } from "../components/Icons";

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Documents() {
  const { activeId, activeOrg } = useOrg();
  const toast = useToast();
  const [docs, setDocs] = useState(null);          // null = loading
  const [uploading, setUploading] = useState(false);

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

  // Open a PDF in a new browser tab
  async function handleOpen(doc) {
    // Open the tab FIRST, while we are still inside the click. Browsers block tabs opened later,
    // after the download finishes, as pop-ups.
    const tab = window.open("", "_blank");
    try {
      const blob = await api.getDocumentFile(doc._id);
      const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      if (tab) {
        tab.location.href = url;
      } else {
        window.location.href = url;             // pop-ups are blocked: open it in this tab instead
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);   // free the memory a minute later
    } catch (err) {
      if (tab) tab.close();
      toast(err.message, "error");
    }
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
                <button className="doc-open" onClick={() => handleOpen(d)} title="Open PDF">
                  <span className="doc-icon">
                    <FileIcon size={22} />
                  </span>
                  <span className="doc-info">
                    <strong className="doc-title">{d.title}</strong>
                    <span className="muted">
                      {formatSize(d.size)} · {new Date(d.createdAt).toLocaleDateString()}
                      {d.pageCount ? ` · ${d.pageCount} pages` : ""}
                    </span>
                  </span>
                </button>
                <StatusBadge status={d.status} title={d.errorMessage} />
                <button className="icon-btn" onClick={() => handleOpen(d)} aria-label={`Open ${d.title}`} title="Open PDF">
                  <ExternalIcon size={18} />
                </button>
                <button className="icon-btn danger-hover" onClick={() => handleDelete(d)} aria-label={`Delete ${d.title}`}>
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
