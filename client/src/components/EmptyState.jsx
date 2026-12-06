// client/src/components/EmptyState.jsx -- friendly "nothing here yet" box

export default function EmptyState({ icon, title, children }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p className="muted">{children}</p>
    </div>
  );
}
