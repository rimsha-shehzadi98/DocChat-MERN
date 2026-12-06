// client/src/pages/Home.jsx -- only visible when logged in

import { useAuth } from "../AuthContext";

export default function Home() {
  const { user, logout } = useAuth();

  return (
    <div className="card">
      <h1>Welcome, {user.name}</h1>
      <p>You are logged in as {user.email}.</p>
      <p>Documents and chat will appear here in the next stages.</p>
      <button onClick={logout}>Log out</button>
    </div>
  );
}
