// client/src/components/ThemeToggle.jsx -- sun/moon button

import { useTheme } from "../ThemeContext";
import { SunIcon, MoonIcon } from "./Icons";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";

  return (
    <button
      className="icon-btn theme-toggle"
      onClick={toggleTheme}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
    >
      {/* Both icons are stacked; CSS rotates and fades between them */}
      <span className={`theme-icon sun${dark ? "" : " active"}`}>
        <SunIcon />
      </span>
      <span className={`theme-icon moon${dark ? " active" : ""}`}>
        <MoonIcon />
      </span>
    </button>
  );
}
