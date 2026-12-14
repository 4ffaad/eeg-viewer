/** Shared by the inline boot script (server) and ThemeToggle (client). */
export const LANDING_THEME_KEY = "epoch-landing-theme";

/** Runs before paint (inline in page.tsx) so a saved dark theme never flashes. */
export const THEME_BOOT = `try{if(localStorage.getItem("${LANDING_THEME_KEY}")==="dark")document.getElementById("landing-root").dataset.theme="dark"}catch(e){}`;
