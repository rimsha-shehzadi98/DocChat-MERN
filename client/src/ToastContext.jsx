// client/src/ToastContext.jsx -- small pop-up messages: toast("Saved", "success")

import { createContext, useCallback, useContext, useState } from "react";
import { CheckIcon, AlertIcon, InfoIcon } from "./components/Icons";

const ToastContext = createContext(null);
let nextId = 1;

const ICONS = { success: CheckIcon, error: AlertIcon, info: InfoIcon };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    // First mark it "leaving" so it can animate out, then remove it
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 250);
  }, []);

  const toast = useCallback(
    (message, type = "info") => {
      const id = nextId++;
      setToasts((list) => [...list, { id, message, type, leaving: false }]);
      window.setTimeout(() => dismiss(id), 3800);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.type] || InfoIcon;
          return (
            <div key={t.id} className={`toast toast-${t.type}${t.leaving ? " leaving" : ""}`} role="status">
              <Icon />
              <span>{t.message}</span>
              <button className="toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss">
                ×
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastContext);
}
