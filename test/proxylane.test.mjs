import { describe, expect, test } from "bun:test";
import { mkdtemp, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAccountRoutes, GET_LINKS, ipsFrom, markUse, noteFor } from "../lib/account-routes.mjs";
import { createProxyLane, originFrom } from "../lib/proxylane.mjs";

/** A ProxyLane that speaks OAuth and MCP, recording what it was asked. */
function fakeProxyLane(tools) {
  const seen = { calls: [], bearer: [] };
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (path === "/oauth/register") {
      seen.register = JSON.parse(init.body);
      return Response.json({ client_id: "c-1" });
    }
    if (path === "/oauth/token") {
      seen.token = Object.fromEntries(new URLSearchParams(init.body));
      return Response.json({ access_token: "at-1", refresh_token: "rt-1", expires_in: 3600 });
    }
    if (path === "/mcp") {
      seen.bearer.push(init.headers.authorization);
      const msg = JSON.parse(init.body);
      if (msg.method === "initialize") {
        return Response.json({ jsonrpc: "2.0", id: msg.id, result: {} }, { headers: { "mcp-session-id": "s-1" } });
      }
      seen.calls.push([msg.params.name, msg.params.arguments, init.headers["mcp-session-id"]]);
      return Response.json({ jsonrpc: "2.0", id: msg.id, result: { structuredContent: tools[msg.params.name]?.(msg.params.arguments) ?? {} } });
    }
    return new Response("no", { status: 404 });
  };
  return { fetchImpl, seen };
}

describe("signing in to ProxyLane", () => {
  test("PKCE sign-in on the plugin's own address, a private token file, and MCP calls with it", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pl-"));
    const { fetchImpl, seen } = fakeProxyLane({ get_account: () => ({ email: "me@x.com" }) });
    const pl = createProxyLane({ dir, port: 3519, fetchImpl });
    expect(await pl.signedIn()).toBe(false);

    const link = new URL(await pl.loginUrl());
    expect(seen.register.redirect_uris).toEqual(["http://127.0.0.1:3519/oauth/callback"]);
    expect(link.origin + link.pathname).toBe("https://proxylane.dev/oauth/authorize");
    expect(link.searchParams.get("code_challenge_method")).toBe("S256");
    expect(link.searchParams.get("scope")).toBe("mcp:use");
    expect(link.searchParams.get("utm_source")).toBe("magpie");
    expect(link.searchParams.get("utm_medium")).toBe("plugin");

    await expect(pl.finishLogin(new URLSearchParams({ code: "x", state: "forged" }))).rejects.toThrow();
    await pl.loginUrl();
    const state = new URL(await pl.loginUrl()).searchParams.get("state");
    await pl.finishLogin(new URLSearchParams({ code: "code-1", state }));
    expect(seen.token).toMatchObject({ grant_type: "authorization_code", code: "code-1", client_id: "c-1" });
    expect(seen.token.code_verifier.length).toBeGreaterThan(40);
    expect((await stat(join(dir, "proxylane", "session.json"))).mode & 0o777).toBe(0o600);

    expect(await pl.call("get_account")).toEqual({ email: "me@x.com" });
    expect(seen.bearer).toEqual(["Bearer at-1", "Bearer at-1"]);
    expect(seen.calls[0][2]).toBe("s-1");

    await pl.logout();
    expect(await pl.signedIn()).toBe(false);
    await expect(pl.call("get_account")).rejects.toMatchObject({ code: 401 });
  });

  test("a ProxyLane error is an error, never an empty answer", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pl-"));
    const { fetchImpl } = fakeProxyLane({});
    let failures = 0;
    const flaky = async (url, init) => (new URL(url).pathname === "/mcp" && JSON.parse(init.body).method === "tools/call" && failures++ < 5 ? Response.json({ message: "database is locked" }, { status: 500 }) : fetchImpl(url, init));
    const pl = createProxyLane({ dir, port: 3519, fetchImpl: flaky });
    const state = new URL(await pl.loginUrl()).searchParams.get("state");
    await pl.finishLogin(new URLSearchParams({ code: "c", state }));
    await expect(pl.call("isp_list_orders")).rejects.toThrow("HTTP 500");
    failures = 4;
    expect(await pl.call("isp_list_orders")).toEqual({});
  });

  test("only a local ProxyLane can stand in for proxylane.dev", () => {
    expect(originFrom({ PROXYLANE_ORIGIN: "http://127.0.0.1:8000/" })).toBe("http://127.0.0.1:8000");
    expect(originFrom({ PROXYLANE_ORIGIN: "https://evil.example" })).toBe("https://proxylane.dev");
    expect(originFrom({})).toBe("https://proxylane.dev");
  });
});

describe("static IPs", () => {
  const listed = {
    orders: [
      { status: "active", name: "Home ISP, United States", time_left: "28 days", connections: [{ ip: "1.1.1.1", url: "http://u:p@1.1.1.1:8000", label: "Agents", color: "teal", note: null }, { ip: "2.2.2.2", url: "http://u:p@2.2.2.2:8000" }] },
      { status: "expired", name: "Old", connections: [{ ip: "3.3.3.3", url: "http://u:p@3.3.3.3:8000" }] },
    ],
  };
  const accounts = [
    { provider: "claude", providerName: "Claude", account: "me@x.com", alias: "Work laptop", plan: "Max", direct: false, level: "account", proxy: "http://u:••••@1.1.1.1:8000", check: { ok: true, ip: "1.1.1.1" }, issues: [] },
    { provider: "codex", providerName: "Codex", account: "ops@x.com", alias: "", plan: "Pro", direct: true, level: "system", proxy: "", check: { ok: true, ip: "9.9.9.9" }, issues: ["direct"] },
  ];

  test("live IPs only, with labels, and which account uses each", () => {
    const ips = markUse(ipsFrom(listed), accounts);
    expect(ips.map((i) => [i.ip, i.label, i.free, i.usedBy])).toEqual([
      ["1.1.1.1", "Agents", false, ["Work laptop"]],
      ["2.2.2.2", null, true, []],
    ]);
    expect(ips[0].masked).toBe("http://u:••••@1.1.1.1:8000");
  });

  test("an IP is named after the account's label, never its email", () => {
    expect(noteFor(accounts[0])).toBe("Work laptop");
    expect(noteFor(accounts[1])).toBe("Codex Pro");
  });

  test("giving an account an IP names it in ProxyLane and hands back the address to paste", async () => {
    const calls = [];
    const proxylane = {
      signedIn: async () => true,
      call: async (name, args) => {
        calls.push([name, args]);
        return name === "isp_list_orders" ? listed : name === "get_account" ? { email: "me@x.com", isp: { balance_usd: 12.5 } } : {};
      },
    };
    const route = createAccountRoutes({ proxylane, open: () => {}, getAccounts: () => accounts });
    const state = await (await route(new Request("http://127.0.0.1:3519/api/proxylane"), new URL("http://127.0.0.1:3519/api/proxylane"))).json();
    expect(state).toMatchObject({ connected: true, email: "me@x.com" });
    expect(state).not.toHaveProperty("balanceUsd");
    // The list the page shows has no full proxy address: its password only goes out on Copy.
    expect(state.ips.every((ip) => ip.url === undefined && ip.masked)).toBe(true);

    const plan = await (await route(new Request("http://127.0.0.1:3519/api/proxylane/plan", { method: "POST", body: "{}" }), new URL("http://127.0.0.1:3519/api/proxylane/plan"))).json();
    expect(plan.plan.map((p) => [p.account, p.keep, p.ip])).toEqual([["me@x.com", true, null], ["ops@x.com", false, "2.2.2.2"]]);

    const req = new Request("http://127.0.0.1:3519/api/proxylane/assign", { method: "POST", body: JSON.stringify({ provider: "codex", account: "ops@x.com", ip: "2.2.2.2" }) });
    const out = await (await route(req, new URL(req.url))).json();
    expect(out).toEqual({ url: "http://u:p@2.2.2.2:8000", note: "Codex Pro", labeled: true });
    expect(calls.at(-1)).toEqual(["isp_label_ips", { ips: ["2.2.2.2"], note: "Codex Pro" }]);
  });

  test("an IP the person already named keeps its name, and nameless IPs are handed out first", async () => {
    const calls = [];
    const named = { orders: [{ status: "active", name: "US", product: "isp_us_standard", connections: [{ ip: "5.5.5.5", url: "http://u:p@5.5.5.5:1", label: "Old farm", color: "orange" }, { ip: "6.6.6.6", url: "http://u:p@6.6.6.6:1" }] }, { status: "preparing", name: "DE", product: "isp_de_standard", ordered_ips: 2, issued_ips: 0, connections: [] }] };
    const proxylane = { signedIn: async () => true, call: async (name, args) => (calls.push([name, args]), name === "isp_list_orders" ? named : {}) };
    const route = createAccountRoutes({ proxylane, open: () => {}, getAccounts: () => accounts });
    const state = await (await route(new Request("http://127.0.0.1:3519/api/proxylane"), new URL("http://127.0.0.1:3519/api/proxylane"))).json();
    expect(state.ips.at(-1)).toMatchObject({ pending: true, count: 2, cc: "DE" });
    const plan = await (await route(new Request("http://127.0.0.1:3519/api/proxylane/plan", { method: "POST", body: "{}" }), new URL("http://127.0.0.1:3519/api/proxylane/plan"))).json();
    expect(plan.plan[1].ip).toBe("6.6.6.6");
    const req = new Request("http://127.0.0.1:3519/api/proxylane/assign", { method: "POST", body: JSON.stringify({ provider: "codex", account: "ops@x.com", ip: "5.5.5.5" }) });
    expect((await (await route(req, new URL(req.url))).json()).labeled).toBe(false);
    expect(calls.some(([name]) => name === "isp_label_ips")).toBe(false);
  });

  test("an IP already named after an account goes back to it, before any nameless one", async () => {
    const listed2 = { orders: [{ status: "active", name: "US", product: "isp_us_standard", connections: [{ ip: "7.7.7.7", url: "http://u:p@7.7.7.7:1" }, { ip: "8.8.4.4", url: "http://u:p@8.8.4.4:1", label: "Codex Pro" }] }] };
    const proxylane = { signedIn: async () => true, call: async (name) => (name === "isp_list_orders" ? listed2 : {}) };
    const route = createAccountRoutes({ proxylane, open: () => {}, getAccounts: () => accounts });
    await route(new Request("http://127.0.0.1:3519/api/proxylane"), new URL("http://127.0.0.1:3519/api/proxylane"));
    const plan = await (await route(new Request("http://127.0.0.1:3519/api/proxylane/plan", { method: "POST", body: "{}" }), new URL("http://127.0.0.1:3519/api/proxylane/plan"))).json();
    expect(plan.plan.find((p) => p.account === "ops@x.com").ip).toBe("8.8.4.4");
  });

  test("an IP named after another account by the plugin takes the new account's name", async () => {
    const calls = [];
    const listed3 = { orders: [{ status: "active", name: "US", product: "isp_us_standard", connections: [{ ip: "7.7.7.7", url: "http://u:p@7.7.7.7:1", label: "Codex Pro", note: "Codex Pro" }] }] };
    const proxylane = { signedIn: async () => true, call: async (name, args) => (calls.push([name, args]), name === "isp_list_orders" ? listed3 : {}) };
    const route = createAccountRoutes({ proxylane, open: () => {}, getAccounts: () => accounts });
    await route(new Request("http://127.0.0.1:3519/api/proxylane"), new URL("http://127.0.0.1:3519/api/proxylane"));
    const req = new Request("http://127.0.0.1:3519/api/proxylane/assign", { method: "POST", body: JSON.stringify({ provider: "claude", account: "me@x.com", ip: "7.7.7.7" }) });
    expect((await (await route(req, new URL(req.url))).json()).labeled).toBe(true);
    expect(calls.at(-1)).toEqual(["isp_label_ips", { ips: ["7.7.7.7"], note: "Work laptop" }]);
  });

  test("two accounts with one label are told apart by provider", () => {
    const twins = [{ provider: "claude", providerName: "Claude", account: "a", alias: "Agent server" }, { provider: "codex", providerName: "Codex", account: "a", alias: "Agent server" }];
    expect(twins.map((r) => noteFor(r, twins))).toEqual(["Agent server (Claude)", "Agent server (Codex)"]);
  });

  test("the page can't order or pay: more IPs open proxylane.dev in the browser", async () => {
    const calls = [];
    const opened = [];
    const proxylane = { signedIn: async () => true, call: async (name, args) => (calls.push([name, args]), {}) };
    const route = createAccountRoutes({ proxylane, open: (link) => opened.push(link), getAccounts: () => [] });
    for (const path of ["buy", "quote", "add-funds", "products"]) {
      const req = new Request(`http://127.0.0.1:3519/api/proxylane/${path}`, { method: "POST", body: JSON.stringify({ product: "isp_us", quantity: 2, days: 30, expectedTotalCents: 1580, key: "k-1", amountUsd: 10 }) });
      expect((await route(req, new URL(req.url))).status).toBe(404);
    }
    expect(calls).toEqual([]);
    for (const what of ["ips", "proxies"]) {
      for (const lang of ["en", "zh"]) {
        const req = new Request("http://127.0.0.1:3519/api/proxylane/get-ips", { method: "POST", body: JSON.stringify({ what, lang }) });
        expect((await (await route(req, new URL(req.url))).json()).url).toBe(GET_LINKS[what][lang]);
      }
    }
    expect(opened).toEqual([
      "https://proxylane.dev/go/magpie-ips",
      "https://proxylane.dev/go/magpie-ips-zh",
      "https://proxylane.dev/go/magpie-proxies",
      "https://proxylane.dev/go/magpie-proxies-zh",
    ]);
  });
});
