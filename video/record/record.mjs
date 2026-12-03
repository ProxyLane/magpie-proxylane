// Clean take of the 0.3.0 plugin page (1280x800 at 1.5x) with a drawn cursor.
// Writes frames, an ffmpeg concat list, the video time of each step (events.json)
// and where the key elements sat on screen at each step (boxes.json).
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://127.0.0.1:3519" });
await ctx.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.id = "fakecur";
    c.style.cssText = "position:fixed;left:640px;top:600px;width:22px;height:22px;z-index:99999;pointer-events:none;transition:left .65s cubic-bezier(.4,0,.2,1),top .65s cubic-bezier(.4,0,.2,1);opacity:0";
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 11-7 1.2L8.5 21z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><i style="position:absolute;left:-12px;top:-12px;width:24px;height:24px;border-radius:50%;border:3px solid #00c2a8;opacity:0;transform:scale(.4)"></i>';
    document.body.append(c);
  });
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on("Page.screencastFrame", async (f) => {
  const name = `f${String(frames.length).padStart(5, "0")}.jpg`;
  writeFileSync(`${out}/${name}`, Buffer.from(f.data, "base64"));
  frames.push([name, Date.now() / 1000]);
  await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
const sleep = (ms) => page.waitForTimeout(ms);
const now = () => Date.now() / 1000;
const events = {};
const boxes = {};
const mark = (name) => { events[name] = now(); };
async function box(label, sel) {
  const b = await page.locator(sel).first().boundingBox();
  boxes[label] = b && { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: Math.round(b.width), h: Math.round(b.height) };
}
async function point(sel) {
  const b = await page.locator(sel).first().boundingBox();
  await page.evaluate(([x, y]) => { const c = document.getElementById("fakecur"); c.style.opacity = 1; c.style.left = x + "px"; c.style.top = y + "px"; }, [b.x + b.width / 2, b.y + b.height / 2]);
  await sleep(700);
  await page.evaluate(() => { const r = document.querySelector("#fakecur i"); r.style.transition = "none"; r.style.opacity = 1; r.style.transform = "scale(.4)"; requestAnimationFrame(() => { r.style.transition = "all .45s"; r.style.opacity = 0; r.style.transform = "scale(1.8)"; }); });
}
async function clickOn(sel) { await point(sel); await page.locator(sel).first().click(); }
const scrollToEl = (sel, offset = 16) => page.evaluate(([sel, offset]) => { const r = document.querySelector(sel).getBoundingClientRect(); window.scrollTo({ top: window.scrollY + r.top - offset, behavior: "smooth" }); }, [sel, offset]);

await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1920, maxHeight: 1200 });
mark("start");
await page.goto("http://127.0.0.1:3519/?theme=light&lang=en");
await page.locator("#accounts .pill.bad").first().waitFor();
await page.locator("#accounts .pill").nth(4).waitFor();
await sleep(400);
mark("checked");
await box("summary", "#summary");
await box("accounts", "#accounts");
await sleep(2300);
mark("connect");
await box("connectBtn", "#me button");
await clickOn("#me button");
await page.locator("#me .who").waitFor({ timeout: 15000 });
mark("connected");
await sleep(1500);
mark("give");
await box("giveAll", "#giveAll");
await clickOn("#giveAll");
await page.locator("#accounts td select").first().waitFor();
await sleep(900);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await sleep(700);
mark("given");
await box("staticCol", "#accounts td select");
await box("note", "#accountsNote");
await sleep(1300);
mark("copy");
await clickOn("#accounts td button.primary");
await sleep(2200);
mark("more");
await scrollToEl("#getIps", 360);
await sleep(1100);
await box("offer", ".offer .promo");
await box("getIps", "#getIps");
await clickOn(".offer .copy-code");
await sleep(1000);
mark("open");
await clickOn("#getIps");
await sleep(1400);
await box("getNote", "#getNote");
mark("labels");
await scrollToEl("#mine", 120);
await sleep(900);
await box("mine", "#mine");
await sleep(1900);
mark("end");
await cdp.send("Page.stopScreencast");

const first = frames[0][1];
let list = "";
for (let i = 0; i < frames.length; i++) {
  const t0 = frames[i][1];
  const t1 = i + 1 < frames.length ? frames[i + 1][1] : t0 + 0.5;
  list += `file '${frames[i][0]}'\nduration ${Math.max(0.02, t1 - t0).toFixed(4)}\n`;
}
list += `file '${frames.at(-1)[0]}'\n`;
writeFileSync(`${out}/list.txt`, list);
const ev = Object.fromEntries(Object.entries(events).map(([k, v]) => [k, +(v - first).toFixed(2)]));
writeFileSync(`${out}/events.json`, JSON.stringify(ev, null, 2));
writeFileSync(`${out}/boxes.json`, JSON.stringify(boxes, null, 2));
console.log("frames", frames.length, JSON.stringify(ev));
console.log(JSON.stringify(boxes));
await browser.close();
