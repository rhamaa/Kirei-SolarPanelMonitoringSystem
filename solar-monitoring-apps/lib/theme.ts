export type Theme = "light" | "dark";

export const THEME_KEY = "theme";

/** Browser bar colour; same values as `--bg` in globals.css. */
export const THEME_BAR: Record<Theme, string> = { light: "#e6e9ee", dark: "#0c0f14" };

/** Runs before first paint so a remembered theme never flashes the other one. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
