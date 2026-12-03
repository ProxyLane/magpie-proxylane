import { describe, expect, test } from "bun:test";
import { assignProxies, checkExit, findIssues } from "../lib/check.mjs";
import { accountsWithProxies, effectiveProxy, resolveChoice } from "../lib/magpie.mjs";
import { maskProxy, parseProxyLine, parseProxyList } from "../lib/proxies.mjs";
import { createHandler } from "../lib/server.mjs";

describe("proxy lines", () => {
  test("reads every format people paste", () => {
    expect(parseProxyLine("1.2.3.4:8080:alice:s3cr:et")).toBeNull();
    expect(parseProxyLine("1.2.3.4:8080:alice:secret").url).toBe("http://alice:secret@1.2.3.4:8080");
    expect(parseProxyLine("alice:secret@1.2.3.4:8080").url).toBe("http://alice:secret@1.2.3.4:8080");
    expect(parseProxyLine("socks5://alice:secret@gw.example.com:1080").scheme).toBe("socks5");
    expect(parseProxyLine("1.2.3.4:8080").url).toBe("http://1.2.3.4:8080");
  });

  test("encodes special characters in ProxyLane's host:port:user:pass", () => {
    expect(parseProxyLine("gw.proxylane.dev:7000:user-country-us:p@ss").url).toBe("http://user-country-us:p%40ss@gw.proxylane.dev:7000");
  });

  test("skips comments, rejects junk and drops duplicates", () => {
    const { proxies, rejected } = parseProxyList("# mine\n1.2.3.4:80:a:b\n\nnot a proxy\n1.2.3.4:80:a:b\nftp://x:21");
    expect(proxies).toHaveLength(1);
    expect(rejected).toEqual(["not a proxy", "ftp://x:21"]);
  });

  test("hides the password on screen", () => {
    expect(maskProxy("http://alice:secret@1.2.3.4:8080")).toBe("http://alice:••••@1.2.3.4:8080");
    expect(maskProxy("http://1.2.3.4:8080")).toBe("http://1.2.3.4:8080");
  });
});

describe("magpie's proxies", () => {
  const saved = [{ id: "home", url: "http://9.9.9.9:3128", user: "u", pass: "p w" }];

  test("a saved proxy resolves with its login", () => {
    expect(resolveChoice("@home", saved)).toBe("http://u:p%20w@9.9.9.9:3128");
    expect(resolveChoice("@gone", saved)).toBe("@gone");
  });

  test("account beats provider beats global; direct means none", () => {
    expect(effectiveProxy({ accountChoice: "", providerChoice: "http://p:1", globalChoice: "http://g:1" })).toEqual({ level: "provider", proxy: "http://p:1", direct: false });
    expect(effectiveProxy({ accountChoice: "direct", providerChoice: "http://p:1" })).toEqual({ level: "account", proxy: "", direct: true });
    expect(effectiveProxy({})).toEqual({ level: "system", proxy: "", direct: true });
  });

  test("accounts carry their own proxy and the label the user gave them", () => {
    const rows = accountsWithProxies({
      quotas: [
        { provider: "claude", name: "Claude", kind: "subscription", user: "Me@Example.com", plan: "MAX" },
        { provider: "claude", name: "Claude", kind: "subscription", user: "spare@example.com" },
        { provider: "claude", name: "Claude", kind: "subscription", user: "named@example.com", alias: "Work laptop" },
        { provider: "relay", name: "Relay", kind: "balance" },
        { provider: "codex", kind: "subscription", user: "far@example.com", from: "office" },
      ],
      providers: { providers: [{ id: "claude", name: "Claude", proxy: "http://p:1", accountProxies: { "me@example.com": "@home" }, accountNames: { "spare@example.com": "Spare seat" } }] },
      settings: { proxy: "", proxies: saved },
    });
    expect(rows.map((r) => [r.account, r.alias, r.level, r.proxy])).toEqual([
      ["Me@Example.com", "", "account", "http://u:p%20w@9.9.9.9:3128"],
      ["spare@example.com", "Spare seat", "provider", "http://p:1"],
      ["named@example.com", "Work laptop", "provider", "http://p:1"],
    ]);
  });
});

describe("checks", () => {
  test("flags direct accounts and accounts sharing an exit", () => {
    const rows = findIssues([
      { provider: "claude", providerName: "Claude", account: "a", direct: false, check: { ok: true, ip: "1.1.1.1" } },
      { provider: "codex", providerName: "Codex", account: "b", alias: "Agent box", direct: false, check: { ok: true, ip: "1.1.1.1" } },
      { provider: "codex", providerName: "Codex", account: "c", direct: true, check: { ok: true, ip: "8.8.8.8" } },
      { provider: "codex", providerName: "Codex", account: "d", direct: false, check: { ok: false, error: "timeout" } },
    ]);
    expect(rows.map((r) => r.issues)).toEqual([["shared"], ["shared"], ["direct"], ["unreachable"]]);
    expect(rows[0].sharedWith).toEqual(["Agent box (Codex)"]);
    expect(rows[1].sharedWith).toEqual(["Claude · a"]);
  });

  test("a broken or shared own proxy is replaced, and an exit IP already kept is never handed out", () => {
    const plan = assignProxies(
      [
        { account: "keeps", level: "account", direct: false, check: { ok: true, ip: "1.1.1.1" }, issues: [] },
        { account: "broken", level: "account", direct: false, check: { ok: false, error: "login" }, issues: ["unreachable"] },
        { account: "shared", level: "account", direct: false, check: { ok: true, ip: "2.2.2.2" }, issues: ["shared"] },
      ],
      [{ url: "http://same:1", check: { ok: true, ip: "1.1.1.1" } }, { url: "http://a:1", check: { ok: true, ip: "3.3.3.3" } }, { url: "http://a2:1", check: { ok: true, ip: "3.3.3.3" } }, { url: "http://b:1", check: { ok: true, ip: "4.4.4.4" } }],
    );
    expect(plan.map((r) => [r.account, r.keep, r.suggested?.url ?? null])).toEqual([
      ["keeps", true, null],
      ["broken", false, "http://a:1"],
      ["shared", false, "http://b:1"],
    ]);
  });

  test("one proxy per account, never twice, and own proxies kept", () => {
    const plan = assignProxies(
      [{ account: "a", level: "account", direct: false }, { account: "b", level: "provider" }, { account: "c", level: "system", direct: true }],
      [{ url: "http://x:1" }],
    );
    expect(plan.map((r) => [r.keep, r.suggested?.url ?? null])).toEqual([[true, null], [false, "http://x:1"], [false, null]]);
  });

  test("checkExit goes through the proxy and reads the location", async () => {
    let seen;
    const fake = async (url, init) => {
      seen = init.proxy;
      return new Response(JSON.stringify({ ip: "5.6.7.8", location: { country: "United States", country_code: "US", city: "Dallas", asn: 7922, isp: "Comcast" } }));
    };
    const out = await checkExit("http://u:p@1.2.3.4:80", { fetchImpl: fake });
    expect(seen).toBe("http://u:p@1.2.3.4:80");
    expect(out).toMatchObject({ ok: true, ip: "5.6.7.8", countryCode: "US", isp: "Comcast" });
    expect(await checkExit("socks5://1.2.3.4:1080", { fetchImpl: fake })).toEqual({ ok: false, error: "socks5" });
  });
});

describe("service", () => {
  const port = 3519;
  const accounts = [{ provider: "claude", providerName: "Claude", account: "a@x.com", level: "system", proxy: "", direct: true }];
  const token = "t".repeat(64);
  const handler = createHandler({
    port,
    token,
    deps: {
      readMagpie: async () => ({ gateway: "127.0.0.1:3425", gatewayError: "", accounts }),
      checkExit: async (proxy) => (proxy ? { ok: true, ip: "5.6.7.8", country: "US" } : { ok: true, ip: "9.9.9.9" }),
    },
  });
  /** A request from the page: /api/ paths carry the token unless `bare` is set. */
  const req = (path, init = {}, { bare = false } = {}) => {
    const withToken = path.startsWith("/api/") && !bare ? `${path}${path.includes("?") ? "&" : "?"}k=${token}` : path;
    return new Request(`http://127.0.0.1:${port}${withToken}`, { ...init, headers: { host: `127.0.0.1:${port}`, ...(init.headers ?? {}) } });
  };

  test("turns away other sites and other Host names", async () => {
    expect((await handler(req("/api/accounts", { headers: { origin: "https://evil.example" } }))).status).toBe(403);
    expect((await handler(new Request("http://rebind.example/api/accounts", { headers: { host: "rebind.example:3519" } }))).status).toBe(403);
    expect((await handler(req("/api/accounts", { headers: { origin: "null" } }))).status).toBe(200);
  });

  test("answers the sandboxed page, whose origin is null, so its browser lets it read the reply", async () => {
    const got = await handler(req("/api/accounts", { headers: { origin: "null" } }));
    expect(got.headers.get("access-control-allow-origin")).toBe("null");
    const preflight = await handler(req("/api/check-accounts", { method: "OPTIONS", headers: { origin: "null", "access-control-request-method": "POST", "access-control-request-headers": "content-type" } }));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("null");
    expect(preflight.headers.get("access-control-allow-headers")).toBe("content-type");
    expect((await handler(req("/api/accounts"))).headers.get("access-control-allow-origin")).toBeNull();
  });

  test("another website's sandboxed frame (Origin: null) without the token gets 403 on every /api/ route", async () => {
    for (const path of ["/api/accounts", "/api/proxylane", "/api/check-accounts", "/api/proxylane/assign", "/api/plan"]) {
      const method = path === "/api/accounts" || path === "/api/proxylane" ? "GET" : "POST";
      const got = await handler(req(path, { method, headers: { origin: "null" }, ...(method === "POST" ? { body: "{}" } : {}) }, { bare: true }));
      expect(got.status).toBe(403);
      expect(await got.json()).toEqual({ error: "stale token", reload: true });
    }
    const wrong = await handler(req(`/api/accounts?k=${"x".repeat(64)}`, { headers: { origin: "null" } }, { bare: true }));
    expect(wrong.status).toBe(403);
  });

  test("the token is only in the page's HTML, which carries no CORS header, so no other page can read it", async () => {
    const page = await handler(req("/", { headers: { origin: "null" } }));
    expect(await page.text()).toContain(`<meta name="proxylane-token" content="${token}">`);
    expect(page.headers.get("access-control-allow-origin")).toBeNull();
    const script = await handler(req("/app.js", { headers: { origin: "null" } }));
    expect(await script.text()).not.toContain(token);
  });

  test("each start has its own token", async () => {
    const page = async (h) => (await (await h(req("/"))).text()).match(/proxylane-token" content="([0-9a-f]+)"/)[1];
    const a = await page(createHandler({ port, deps: { readMagpie: async () => ({ accounts: [] }) } }));
    const b = await page(createHandler({ port, deps: { readMagpie: async () => ({ accounts: [] }) } }));
    expect(a).toHaveLength(64);
    expect(a).not.toBe(b);
  });

  test("the page's policy names the service itself, which a sandboxed frame's 'self' doesn't match in WebKit", async () => {
    const policy = (await handler(req("/", { headers: { origin: "null" } }))).headers.get("content-security-policy");
    expect(policy).toContain("script-src 'self' http://127.0.0.1:3519;");
    expect(policy).toContain("connect-src 'self' http://127.0.0.1:3519");
    expect(policy).not.toContain("frame-ancestors");
  });

  test("matches a pasted list to accounts and hides passwords except in the copy value", async () => {
    const res = await handler(req("/api/plan", { method: "POST", body: JSON.stringify({ text: "1.2.3.4:80:u:secret\nbad line" }) }));
    const body = await res.json();
    expect(body.rejected).toEqual(["bad line"]);
    expect(body.plan[0].suggested.masked).toBe("http://u:••••@1.2.3.4:80");
    expect(body.plan[0].suggested.url).toBe("http://u:secret@1.2.3.4:80");
    expect(JSON.stringify(body.proxies)).not.toContain("secret");
  });

  test("check-accounts marks a direct account", async () => {
    const body = await (await handler(req("/api/check-accounts", { method: "POST", body: "{}" }))).json();
    expect(body.accounts[0].issues).toEqual(["direct"]);
    expect(body.own.ip).toBe("9.9.9.9");
  });
});

describe("version", () => {
  test("the MCP client names the version in package.json", async () => {
    const { VERSION } = await import("../lib/proxylane.mjs");
    const pkg = JSON.parse(await Bun.file(new URL("../package.json", import.meta.url)).text());
    expect(VERSION).toBe(pkg.version);
  });
});
