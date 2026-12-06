// client/src/components/StatusBadge.jsx -- coloured pill for a document's status

const LABELS = {
  uploaded: "Uploaded",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
};

const HINTS = {
  uploaded: "Waiting for the background worker to pick it up",
  processing: "Being prepared for questions",
  ready: "Ready for questions",
};

export default function StatusBadge({ status, title }) {
  return (
    <span className={`badge badge-${status}`} title={title || HINTS[status]}>
      <span className="badge-dot" />
      {LABELS[status] || status}
    </span>
  );
}
