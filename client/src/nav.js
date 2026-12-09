// client/src/nav.js -- small helpers for "log in, then come back to where you were going"

// Reads ?next=/somewhere from a page address. Only same-site paths are accepted: "next=https://evil.com"
// or "next=//evil.com" would turn a login page into a way to send people to another website.
export function safeNext(search) {
  const next = new URLSearchParams(search).get("next");
  if (next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")) return next;
  return "/";
}

// Adds ?next=...&email=... to a path
export function withNext(path, next, email) {
  const params = new URLSearchParams();
  if (next) params.set("next", next);
  if (email) params.set("email", email);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
