// client/src/useDocViewer.jsx
// Shared by the Documents and Search pages: "open this PDF (optionally at page N) in the viewer window".
//
//   const { openDoc, openingId, viewerElement } = useDocViewer();
//   <button onClick={() => openDoc(doc._id, doc.title, 14)}>...</button>
//   {viewerElement}        // put this once in the page

import { lazy, Suspense, useState } from "react";
import { api } from "./api/client";
import { useToast } from "./ToastContext";

// The viewer (and the big pdf.js library inside it) is only downloaded the first time someone opens a PDF
const PdfViewer = lazy(() => import("./components/PdfViewer"));

export function useDocViewer() {
  const toast = useToast();
  const [viewer, setViewer] = useState(null);       // the PDF currently open, or null
  const [openingId, setOpeningId] = useState(null); // which document is being fetched

  async function openDoc(id, title, page = 1) {
    setOpeningId(id);
    try {
      const blob = await api.getDocumentFile(id);
      setViewer({ title, page, blob, data: await blob.arrayBuffer() });
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setOpeningId(null);
    }
  }

  // Save the file to the computer
  function download() {
    const url = URL.createObjectURL(viewer.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = viewer.title;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const viewerElement = viewer ? (
    <Suspense fallback={null}>
      <PdfViewer
        title={viewer.title}
        data={viewer.data}
        initialPage={viewer.page}
        onClose={() => setViewer(null)}
        onDownload={download}
      />
    </Suspense>
  ) : null;

  return { openDoc, openingId, viewerElement };
}
