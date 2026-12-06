// client/src/pages/Documents.jsx -- placeholder until stage 6 (upload)

import { useOrg } from "../OrgContext";
import EmptyState from "../components/EmptyState";
import { FileIcon } from "../components/Icons";

export default function Documents() {
  const { activeOrg } = useOrg();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Documents</h1>
          <p className="muted">PDFs uploaded to {activeOrg?.name}. Only its members can see them.</p>
        </div>
        <button className="btn btn-primary" disabled title="Coming in the next stage">
          Upload PDF
        </button>
      </div>

      <div className="card">
        <EmptyState icon={<FileIcon size={30} />} title="No documents yet">
          PDF upload arrives in the next stage. Uploaded files will appear here with a status: processing, ready or
          failed.
        </EmptyState>
      </div>
    </>
  );
}
