// The plugin's local service: the page magpie shows navigates here.
//
// Listens on 127.0.0.1 only. A request must name this service as its Host
// (no DNS rebinding) and come from no origin, the sandboxed page's "null"
// one, or this service itself: another site in a browser can't make it
// check proxies.

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assignProxies, checkExit, findIssues } from "./check.mjs";
import { createAccountRoutes } from "./account-routes.mjs";
import { configDir, readMagpie } from "./magpie.mjs";
import { createProxyLane, openInBrowser, originFrom } from "./proxylane.mjs";
import { maskProxy, parseProxyList } from "./proxies.mjs";

const UI = join(dirname(fileURLToPath(import.meta.url)), "..", "ui");
const FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/icon.svg": ["icon.svg", "image/svg+xml"],
};
/**
 * The page's policy. magpie's frame is sandboxed, so the page's origin is opaque and WebKit
 * (magpie's window on a Mac) matches 'self' to nothing: the service names itself as well.
 * No frame-ancestors: WebKit refused the page in magpie's window with any value tried
 * (*, loopback, app: and magpie:), and * let every site frame it anyway.
 */
const policy = (self) =>
  `default-src 'self' ${self}; img-src 'self' ${self} data:; style-src 'self' ${self}; script-src 'self' ${self}; connect-src 'self' ${self}`;

export const DEFAULT_PORT = 3519;
const PREFLIGHT = {
  "access-control-allow-origin": "null",
  "access-control-allow-methods": "GET, POST",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "600",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function allowed(req, port) {
  const host = req.headers.get("host") ?? "";
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
    return false;
  }
  const origin = req.headers.get("origin");
  return origin === null || origin === "null" || origin === `http://${host}`;
}

/** Each account with its masked proxy, for the page. */
function present(row) {
  return { ...row, proxy: maskProxy(row.proxy) };
}

export function createHandler({ port, deps = {} }) {
  const read = deps.readMagpie ?? readMagpie;
  const check = deps.checkExit ?? checkExit;
  let lastAccounts = [];
  const proxylane = deps.proxylane ?? createProxyLane({ dir: configDir(process.env), port, origin: originFrom(process.env) });
  const account = createAccountRoutes({ proxylane, open: deps.open ?? ((link) => openInBrowser(link)), getAccounts: () => lastAccounts, picksFile: deps.proxylane ? "" : join(configDir(process.env), "proxylane", "picks.json") });

  return async function handle(req) {
    if (!allowed(req, port)) {
      return new Response("Forbidden", { status: 403 });
    }
    // magpie frames the page with sandbox="allow-scripts": its origin is "null", so
    // each request to this service is cross-origin and its reply needs CORS to be read.
    const sandboxed = req.headers.get("origin") === "null";
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: sandboxed ? PREFLIGHT : {} });
    }
    const res = await route(req);
    if (sandboxed) {
      res.headers.set("access-control-allow-origin", "null");
    }
    return res;
  };

  async function route(req) {
    const url = new URL(req.url);
    const answered = await account(req, url);
    if (answered) {
      return answered;
    }
    if (req.method === "GET" && FILES[url.pathname]) {
      const [file, type] = FILES[url.pathname];
      return new Response(await readFile(join(UI, file)), {
        headers: { "content-type": type, "content-security-policy": policy(`http://${req.headers.get("host")}`), "cache-control": "no-store" },
      });
    }
    if (req.method === "GET" && url.pathname === "/api/accounts") {
      const state = await read();
      lastAccounts = state.accounts;
      return json({ ...state, accounts: state.accounts.map(present) });
    }
    if (req.method === "POST" && url.pathname === "/api/check-accounts") {
      const state = await read();
      const own = await check("");
      const rows = await Promise.all(
        state.accounts.map(async (row) => ({ ...row, check: row.direct ? own : await check(row.proxy) })),
      );
      lastAccounts = findIssues(rows);
      return json({ ...state, own, accounts: lastAccounts.map(present) });
    }
    if (req.method === "POST" && url.pathname === "/api/plan") {
      const body = await req.json().catch(() => ({}));
      const { proxies, rejected } = parseProxyList(body.text);
      const checked = await Promise.all(proxies.slice(0, 200).map(async (p) => ({ ...p, check: await check(p.url) })));
      const usable = checked.filter((p) => p.check.ok || p.check.error === "socks5");
      const accounts = lastAccounts.length ? lastAccounts : (await read()).accounts;
      const plan = assignProxies(accounts, usable, { replaceAll: Boolean(body.replaceAll) }).map((row) => ({
        ...present(row),
        suggested: row.suggested ? { ...row.suggested, masked: maskProxy(row.suggested.url) } : null,
      }));
      const given = new Set(plan.filter((r) => r.suggested).map((r) => r.suggested.url));
      const keptIps = new Set(plan.filter((r) => r.keep && r.check?.ip).map((r) => r.check.ip));
      const leftOver = usable.filter((p) => !given.has(p.url));
      const sameIp = leftOver.filter((p) => p.check.ip && (keptIps.has(p.check.ip) || plan.some((r) => r.suggested?.check?.ip === p.check.ip))).length;
      return json({
        plan,
        proxies: checked.map((p) => ({ ...p, url: undefined, masked: maskProxy(p.url) })),
        rejected,
        sameIp,
        spare: leftOver.length - sameIp,
      });
    }
    return json({ error: "not found" }, 404);
  }
}

/** Starts the service once; a second call answers with the first. */
export function startServer({ port = DEFAULT_PORT } = {}) {
  const server = Bun.serve({ hostname: "127.0.0.1", port, fetch: createHandler({ port }) });
  return { port: server.port, stop: () => server.stop(true) };
}
