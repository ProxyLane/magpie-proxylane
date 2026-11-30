// magpie's page frame can't fetch anything (connect-src 'none'); the one
// thing it can do is navigate itself. So it goes to the plugin's local
// service, taking the window's theme and language along.
(async () => {
  let port = 3519;
  let service = "";
  const q = new URLSearchParams();
  try {
    const theme = await window.magpie?.ready;
    if (theme) {
      q.set("theme", theme.dark ? "dark" : "light");
      if (theme.lang) q.set("lang", theme.lang);
    }
  } catch { /* no bridge: defaults */ }
  try {
    const s = window.magpie?.service;
    if (typeof s === "string" && /^https?:\/\//.test(s)) service = s;
  } catch { /* an older magpie */ }
  try {
    const o = await window.magpie?.options?.get?.();
    if (o && Number(o.port) > 0) port = Number(o.port);
  } catch { /* default port */ }
  const base = service || `http://127.0.0.1:${port}/`;
  location.replace(`${base}${base.includes("?") ? "&" : "?"}${q}`);
})();
