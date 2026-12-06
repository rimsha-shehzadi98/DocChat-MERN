// client/src/components/DropZone.jsx -- drag a PDF onto it, or click to choose one

import { useRef, useState } from "react";
import { UploadIcon } from "./Icons";

export default function DropZone({ onFiles, busy }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  function handleDrop(e) {
    e.preventDefault();                       // otherwise the browser would open the PDF itself
    setDragging(false);
    if (busy) return;
    if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
  }

  function handleChoose(e) {
    if (e.target.files.length) onFiles([...e.target.files]);
    e.target.value = "";                      // allow choosing the same file again later
  }

  return (
    <div
      className={`dropzone${dragging ? " dragging" : ""}${busy ? " busy" : ""}`}
      onClick={() => !busy && inputRef.current.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !busy && inputRef.current.click()}
    >
      <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={handleChoose} />
      <div className="dropzone-icon">{busy ? <span className="spinner small" /> : <UploadIcon size={26} />}</div>
      <strong>{busy ? "Uploading..." : dragging ? "Drop to upload" : "Drag PDFs here, or click to browse"}</strong>
      <span className="muted">PDF files up to 20 MB</span>
    </div>
  );
}
