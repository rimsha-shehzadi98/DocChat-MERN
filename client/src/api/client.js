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
  // A FormData (file upload) must NOT get a Content-Type from us: the browser adds it,
  // including the boundary text that separates the parts.
  const isForm = body instanceof FormData;
  if (body && !isForm) headers["Content-Type"] = "application/json";

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  // The server double-checks this against the database, so it can't be used to peek at other companies
  const orgId = getOrgId();
  if (orgId) headers["X-Org-Id"] = orgId;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });

  // 204 means "success, nothing to read"
  const data = res.status === 204 ? null : await res.json();

  if (!res.ok) {
    // Express sends { error: "..." } -- turn it into a normal JS error
    throw new Error(data?.error || "Something went wrong");
  }
  return data;
}

// Download a file as a Blob. A normal <a href> can't send our login header, so we fetch it ourselves.
async function requestBlob(path) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const orgId = getOrgId();
  if (orgId) headers["X-Org-Id"] = orgId;

  const res = await fetch(`${API_URL}${path}`, { headers });
  if (!res.ok) {
    let message = "Could not open the file";
    try {
      message = (await res.json()).error || message;
    } catch {
      /* the reply wasn't JSON: keep the default message */
    }
    throw new Error(message);
  }
  return res.blob();
}

// Ask the chat. The server replies with a STREAM of events (status, sources, token, done, error),
// so words can appear as they are written. `on` holds one function per event name.
async function chatStream(question, history, on, signal) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const orgId = getOrgId();
  if (orgId) headers["X-Org-Id"] = orgId;

  const res = await fetch(`${API_URL}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ question, history }),
    signal,
  });

  // Problems found before streaming starts (not logged in, empty question, too many requests) come as normal JSON
  if (!res.ok || !res.headers.get("content-type")?.includes("text/event-stream")) {
    let message = "Something went wrong";
    try {
      message = (await res.json()).error || message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop();                         // the last block may be unfinished
    for (const block of blocks) {
      const event = block.match(/^event: (.+)$/m)?.[1];
      const data = block.match(/^data: (.+)$/m)?.[1];
      if (event && data && on[event]) on[event](JSON.parse(data));
    }
  }
}

export const api = {
  register: (name, email, password) =>
    request("/api/auth/register", { method: "POST", body: { name, email, password } }),
  login: (email, password) =>
    request("/api/auth/login", { method: "POST", body: { email, password } }),
  me: () => request("/api/auth/me"),

  listOrgs: () => request("/api/orgs"),
  createOrg: (name) => request("/api/orgs", { method: "POST", body: { name } }),

  listDocuments: () => request("/api/documents"),
  uploadDocument: (file) => {
    const form = new FormData();
    form.append("file", file);              // "file" must match upload.single("file") on the server
    return request("/api/documents", { method: "POST", body: form });
  },
  deleteDocument: (id) => request(`/api/documents/${id}`, { method: "DELETE" }),
  getDocumentFile: (id) => requestBlob(`/api/documents/${id}/file`),
  retryDocument: (id) => request(`/api/documents/${id}/retry`, { method: "POST" }),

  listMembers: () => request("/api/members"),
  changeRole: (userId, role) => request(`/api/members/${userId}`, { method: "PATCH", body: { role } }),
  removeMember: (userId) => request(`/api/members/${userId}`, { method: "DELETE" }),

  listInvites: () => request("/api/invites"),
  createInvite: (email, role) => request("/api/invites", { method: "POST", body: { email, role } }),
  cancelInvite: (id) => request(`/api/invites/${id}`, { method: "DELETE" }),

  // For the person who received an invitation link
  invitationInfo: (token) => request(`/api/invitations/${encodeURIComponent(token)}`),
  acceptInvitation: (token) => request(`/api/invitations/${encodeURIComponent(token)}/accept`, { method: "POST" }),

  search: (query) => request("/api/search", { method: "POST", body: { query } }),

  chat: chatStream,
  chatHistory: () => request("/api/chat/history"),
  clearChatHistory: () => request("/api/chat/history", { method: "DELETE" }),

  listNotes: () => request("/api/notes"),
  createNote: (text) => request("/api/notes", { method: "POST", body: { text } }),
  deleteNote: (id) => request(`/api/notes/${id}`, { method: "DELETE" }),
};
