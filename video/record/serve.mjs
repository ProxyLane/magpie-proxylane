// Demo service for the 0.3.0 film: the real plugin handler with pretend magpie
// accounts, pretend exit checks and a pretend ProxyLane account. Nothing leaves
// this computer: links the page would open are only recorded.
import { createHandler } from "../../lib/server.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const accounts = [
  { provider: "claude", providerName: "Claude", account: "design@studio.dev", alias: "Design laptop", plan: "Max", level: "system", proxy: "", direct: true },
  { provider: "claude", providerName: "Claude", account: "ops@studio.dev", alias: "Agent server", plan: "Max", level: "provider", proxy: "http://office:secret@45.86.12.40:3128", direct: false },
  { provider: "codex", providerName: "Codex", account: "ops@studio.dev", alias: "Agent server", plan: "Pro", level: "provider", proxy: "http://office:secret@45.86.12.40:3128", direct: false },
  { provider: "chatgpt", providerName: "ChatGPT", account: "team@studio.dev", alias: "Support team", plan: "Plus", level: "account", proxy: "http://team:secret@73.142.18.201:8000", direct: false },
  { provider: "claude", providerName: "Claude", account: "intern@studio.dev", alias: "Research", plan: "Pro", level: "system", proxy: "", direct: true },
];
const exits = {
  "": { ip: "91.214.65.18", city: "Lisbon", country: "Portugal", countryCode: "PT", isp: "MEO" },
  "http://office:secret@45.86.12.40:3128": { ip: "45.86.12.40", city: "Frankfurt", country: "Germany", countryCode: "DE", isp: "Hosting DC" },
  "http://team:secret@73.142.18.201:8000": { ip: "73.142.18.201", city: "Dallas", country: "United States", countryCode: "US", isp: "Comcast" },
};

/** The pretend account's static IPs: three nameless (free to give) and one the person named. */
const ips = [
  ["98.56.211.47", null, null],
  ["71.183.40.122", null, null],
  ["24.162.93.15", null, null],
  ["91.64.17.203", "Old farm", "orange"],
];
const orders = () => ({
  orders: [
    {
      status: "active",
      name: "Regular ISP",
      product: "isp_us_standard",
      time_left: "27 days",
      ends: new Date(Date.now() + 27 * 86400000).toISOString(),
      connections: ips.map(([ip, label, color]) => ({ ip, url: `http://alex:k8Jd2pQ@${ip}:8000`, label, color, note: label })),
    },
  ],
  manage_url: "https://proxylane.dev/dashboard/isp-proxies",
});

let signedIn = false;
const opened = [];
const proxylane = {
  origin: "https://proxylane.dev",
  signedIn: async () => signedIn,
  loginUrl: async () => {
    setTimeout(() => { signedIn = true; }, 1200);
    return "https://proxylane.dev/oauth/authorize?demo=1";
  },
  logout: async () => { signedIn = false; },
  call: async (name, args) => {
    if (!signedIn) {
      const err = new Error("signed out");
      err.code = 401;
      throw err;
    }
    if (name === "get_account") return { email: "alex@studio.dev", isp: {} };
    if (name === "isp_list_orders") return orders();
    if (name === "isp_label_ips") {
      for (const row of ips) if (args.ips.includes(row[0])) { row[1] = args.note; row[2] = "teal"; }
      return {};
    }
    throw new Error(`unexpected tool ${name}`);
  },
};

const handler = createHandler({
  port: 3519,
  deps: {
    proxylane,
    readMagpie: async () => ({ gateway: "127.0.0.1:3425", gatewayError: "", accounts }),
    checkExit: async (proxy) => {
      await wait(500 + Math.random() * 500);
      const e = exits[proxy];
      return e ? { ok: true, ...e } : { ok: false, error: "timeout" };
    },
    open: (url) => { opened.push(url); },
  },
});
Bun.serve({ hostname: "127.0.0.1", port: 3519, fetch: (req) => (new URL(req.url).pathname === "/harness/opened" ? Response.json(opened) : handler(req)) });
console.log("ready");
