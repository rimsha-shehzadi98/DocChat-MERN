// client/src/components/StatusBadge.jsx -- coloured pill for a document's status

const LABELS = {
  uploaded: "Uploaded",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
};

export default function StatusBadge({ status, title }) {
  return (
    <span className={`badge badge-${status}`} title={title}>
      <span className="badge-dot" />
      {LABELS[status] || status}
    </span>
  );
}
