// client/src/api/client.js
// The ONLY place that talks to the Express API. Pages call these functions.

const API_URL = import.meta.env.VITE_API_URL;

export function getToken() {
  return localStorage.getItem("token");
}

export function saveToken(token) {
  localStorage.setItem("token", token);
}

export function clearToken() {
  localStorage.removeItem("token");
  localStorage.removeItem("orgId");   // forget the chosen company too
}

// Which company the user is currently working in
export function getOrgId() {
  return localStorage.getItem("orgId");
}

export function saveOrgId(orgId) {
  localStorage.setItem("orgId", orgId);
}

// Sends a request to Express. Adds the login token and the chosen company automatically.
async function request(path, { method = "GET", body } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  // The server double-checks this against the database, so it can't be used to peek at other companies
  const orgId = getOrgId();
  if (orgId) headers["X-Org-Id"] = orgId;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  // 204 means "success, nothing to read"
  const data = res.status === 204 ? null : await res.json();

  if (!res.ok) {
    // Express sends { error: "..." } -- turn it into a normal JS error
    throw new Error(data?.error || "Something went wrong");
  }
  return data;
}

export const api = {
  register: (name, email, password) =>
    request("/api/auth/register", { method: "POST", body: { name, email, password } }),
  login: (email, password) =>
    request("/api/auth/login", { method: "POST", body: { email, password } }),
  me: () => request("/api/auth/me"),

  listOrgs: () => request("/api/orgs"),
  createOrg: (name) => request("/api/orgs", { method: "POST", body: { name } }),

  listNotes: () => request("/api/notes"),
  createNote: (text) => request("/api/notes", { method: "POST", body: { text } }),
  deleteNote: (id) => request(`/api/notes/${id}`, { method: "DELETE" }),
};
