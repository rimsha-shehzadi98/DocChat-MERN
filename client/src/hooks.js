// client/src/hooks.js -- small reusable helpers

import { useEffect } from "react";

// Calls onClose when the user clicks outside `ref`'s element or presses Escape.
// Used by dropdown menus.
export function useOutsideClose(ref, open, onClose) {
  useEffect(() => {
    if (!open) return;
    function onClick(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, onClose]);
}
