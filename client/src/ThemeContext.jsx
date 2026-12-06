// client/src/ThemeContext.jsx -- light / dark mode, remembered between visits

import { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext(null);

function readInitialTheme() {
  // index.html already put the right value on <html> before the page was drawn
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readInitialTheme);

  function toggleTheme() {
    const root = document.documentElement;
    // This class switches colour transitions on for a moment, so the change fades smoothly
    root.classList.add("theme-transition");
    window.setTimeout(() => root.classList.remove("theme-transition"), 450);
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  }

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("theme", theme);
    } catch {
      /* storage blocked: the theme just won't be remembered */
    }
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  return useContext(ThemeContext);
}
