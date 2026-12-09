// client/src/App.jsx -- decides which page shows for which address

import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { OrgProvider } from "./OrgContext";
import AppLayout from "./components/AppLayout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Documents from "./pages/Documents";
import Chat from "./pages/Chat";
import Search from "./pages/Search";
import Members from "./pages/Members";
import InvitePage from "./pages/InvitePage";
import Notes from "./pages/Notes";

// Wraps the app frame: if nobody is logged in, send them to /login instead
function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="boot"><span className="spinner" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/invite/:token" element={<InvitePage />} />

      {/* Every logged-in page lives inside the same frame (top bar + sidebar) */}
      <Route
        element={
          <Protected>
            <OrgProvider>
              <AppLayout />
            </OrgProvider>
          </Protected>
        }
      >
        <Route index element={<Navigate to="/documents" replace />} />
        <Route path="/documents" element={<Documents />} />
        <Route path="/search" element={<Search />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/members" element={<Members />} />
        <Route path="/notes" element={<Notes />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
