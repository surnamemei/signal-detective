type Locale = "zh" | "en";
const key = "signal-detective.language";
function initial(): Locale {
  const query = new URL(location.href).searchParams.get("lang");
  if (query === "en" || query === "zh") return query;
  try {
    const saved = localStorage.getItem(key);
    if (saved === "zh" || saved === "en") return saved;
  } catch { /* Storage is optional. */ }
  return navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
}
let locale = initial();
export const t = (zh: string, en: string) => locale === "zh" ? zh : en;
export function switchLocale() {
  locale = locale === "zh" ? "en" : "zh";
  try { localStorage.setItem(key, locale); } catch { /* Private browsing */ }
  const url = new URL(location.href);
  url.searchParams.set("lang", locale);
  history.replaceState(null, "", url);
}
