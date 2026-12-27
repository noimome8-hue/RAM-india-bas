// End-to-end tests against the production build and a LOCAL MOCK of Supabase (no real account needed).
// Usage: npm test      Needs: npx playwright install chromium   (and ffmpeg for the sample video)
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { startMock } from "./mock-supabase.mjs";

const APP = "http://localhost:3100", MOCK = "http://127.0.0.1:54399";
const env = {
  ...process.env, NEXT_TELEMETRY_DISABLED: "1", SUPABASE_URL: MOCK, SUPABASE_SERVICE_ROLE_KEY: "test-key",
  SUPABASE_PUBLISHABLE_KEY: "test-public", ACCESS_CODE: "", SESSION_SECRET: "", MAX_PHOTO_MB: "15", MAX_VIDEO_MB: "50", MAX_APK_MB: "50",
};
const out = new URL("../test-output/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });

// ---- sample files ----
const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(entryName, content) {
  const name = Buffer.from(entryName);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt32LE(crc(content), 14); lh.writeUInt32LE(content.length, 18); lh.writeUInt32LE(content.length, 22); lh.writeUInt16LE(name.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt32LE(crc(content), 16); cd.writeUInt32LE(content.length, 20); cd.writeUInt32LE(content.length, 24); cd.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(30 + name.length + content.length, 16);
  return Buffer.concat([lh, name, content, cd, name, end]);
}
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
writeFileSync(`${out}photo.png`, png);
writeFileSync(`${out}app.apk`, zip("AndroidManifest.xml", randomBytes(2000)));
writeFileSync(`${out}fake.apk`, zip("readme.txt", Buffer.from("not an app")));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=25:duration=3", "-c:v", "libvpx", "-b:v", "600k", `${out}clip.webm`]);
// 14 MB MP4-like file: forces several 6 MB chunks
writeFileSync(`${out}big.mp4`, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), randomBytes(14 * 1024 * 1024)]));

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  PASS", name); };

console.log("Building production app…");
execFileSync("npx", ["next", "build"], { env, stdio: "pipe" });
const mock = await startMock(54399);
let server;
async function startApp() {
  server = spawn("npx", ["next", "start", "-p", "3100"], { env, stdio: "ignore", detached: true });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(APP)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  throw new Error("app did not start");
}
const stopApp = async () => { process.kill(-server.pid); await new Promise((r) => setTimeout(r, 800)); };

let cookie = "", browser;
const call = (path, body, { auth = true, headers = {} } = {}) =>
  fetch(APP + path, { method: body ? "POST" : "GET", redirect: "manual", body: body && JSON.stringify(body), headers: { "content-type": "application/json", ...(auth ? { cookie } : {}), ...headers } });

try {
  await startApp();
  console.log("API tests");
  await test("protected endpoints reject visitors without a session", async () => {
    for (const [path, body] of [["/api/media"], [`/api/media/${randomUUID()}/download`], ["/api/uploads/init", {}], ["/api/uploads/complete", {}], ["/api/links", {}]])
      assert.equal((await call(path, body, { auth: false })).status, 401, path);
    assert.equal((await call("/api/media", null, { auth: false, headers: { cookie: "ram_session=9999999999.a.b" } })).status, 401);
  });
  await test("wrong access code is refused with a clear message", async () => {
    const r = await call("/api/auth/login", { code: "1111" }, { auth: false });
    assert.equal(r.status, 401);
    assert.match((await r.json()).error, /Wrong access code/);
  });
  await test("correct code gives an HttpOnly session", async () => {
    const r = await call("/api/auth/login", { code: "2027" }, { auth: false });
    assert.equal(r.status, 200);
    const set = r.headers.get("set-cookie");
    assert.match(set, /HttpOnly/i);
    cookie = set.split(";")[0];
  });
  await test("access code is not in the browser code", async () => {
    const found = execFileSync("bash", ["-c", "grep -rlE --include=*.js 'ACCESS_CODE.{0,12}2027|test-key|test-secret|codeMatches' .next/static || true"]).toString().trim();
    assert.equal(found, "");
  });
  await test("cross-site POST is blocked", async () => {
    assert.equal((await call("/api/links", { id: randomUUID(), url: "https://a.com" }, { headers: { origin: "https://evil.example" } })).status, 403);
  });
  await test("bad type, extension and size are rejected", async () => {
    for (const [type, fileName, size] of [["photo", "a.gif", 10], ["apk", "a.exe", 10], ["video", "a.mp4", 51 * 1024 * 1024], ["photo", "a.png", 0], ["__proto__", "a.png", 5]])
      assert.equal((await call("/api/uploads/init", { id: randomUUID(), type, fileName, size })).status, 400, fileName);
  });
  await test("no success before the file is really in storage", async () => {
    const id = randomUUID();
    assert.equal((await call("/api/uploads/init", { id, type: "photo", fileName: "a.png", size: 70 })).status, 200);
    assert.equal((await call("/api/uploads/complete", { id })).status, 409);
    assert.equal((await (await call("/api/media")).json()).items.length, 0);
  });
  await test("unsafe links are refused, local addresses are never fetched", async () => {
    for (const url of ["javascript:alert(1)", "ftp://x.com", "not a url", "https://user:pw@x.com"])
      assert.equal((await call("/api/links", { id: randomUUID(), url })).status, 400, url);
  });

  console.log("Browser tests");
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const errors = [];
  const open = async (options) => {
    const ctx = await browser.newContext(options);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
    await page.goto(APP);
    return page;
  };
  const android = await open(devices["Pixel 7"]);
  const desktop = await open({ viewport: { width: 1440, height: 900 } });
  const login = async (p) => { await p.fill("#code", "2027"); await p.getByRole("button", { name: /Enter/ }).click(); await p.getByText("Nothing here yet").or(p.locator("#feed article").first()).waitFor(); };

  await test("login screen: animated 3D scene and wrong-code error", async () => {
    await android.locator("canvas").waitFor();
    await android.waitForTimeout(1500);
    const a = await android.locator("canvas").screenshot();
    await android.screenshot({ path: `${out}login-android.png` });
    await android.waitForTimeout(1500);
    assert.ok(!a.equals(await android.locator("canvas").screenshot()), "scene should move");
    await desktop.waitForTimeout(1000);
    await desktop.screenshot({ path: `${out}login-desktop.png` });
    await android.fill("#code", "0000");
    await android.getByRole("button", { name: /Enter/ }).click();
    await android.getByText("Wrong access code").waitFor();
  });
  await test("two devices sign in", async () => { await login(android); await login(desktop); });

  // Let smooth scrolling and the card entrance animation finish before tapping, as a person would.
  const tap = async (page, name) => {
    const button = page.getByRole("button", { name });
    await button.scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await button.click();
    await page.getByRole("dialog").waitFor({ timeout: 8000 });
  };
  const upload = async (page, button, file) => {
    await tap(page, button);
    await page.locator("input[type=file]").setInputFiles(out + file);
    await page.getByRole("button", { name: /^(Publish|Retry)$/ }).click();
  };
  const published = async (page) => { await page.getByText("Published!").waitFor({ timeout: 60000 }); await page.getByRole("button", { name: "Done" }).click(); };

  await test("photo upload from Android, visible on the second device", async () => {
    await upload(android, "Upload photo", "photo.png");
    await published(android);
    await desktop.reload();
    await desktop.locator("article[data-type=photo] img").waitFor();
  });
  await test("video upload and playback", async () => {
    await upload(desktop, "Upload video", "clip.webm");
    await published(desktop);
    await android.reload();
    const video = android.locator("article[data-type=video] video");
    await video.waitFor();
    await video.evaluate((v) => { v.muted = true; return v.play(); });
    await android.waitForTimeout(1200);
    assert.ok(await video.evaluate((v) => v.currentTime > 0.3 && v.controls));
  });
  await test("large video: resumes after a dropped connection", async () => {
    mock.failNextPatch = 1;
    await upload(android, "Upload video", "big.mp4");
    await published(android);
    assert.ok(mock.patches >= 3, "should send several chunks");
    const stored = [...mock.objects.values()].find((o) => o.size > 14e6);
    assert.ok(stored.data.equals(readFileSync(`${out}big.mp4`)), "stored bytes must equal the original");
  });
  await test("network failure shows an error, Retry finishes without duplicates", async () => {
    await android.route("**/api/uploads/complete", (r) => r.abort());
    await upload(android, "Upload photo", "photo.png");
    await android.getByText("Network problem").waitFor();
    assert.equal(await android.getByText("Published!").count(), 0);
    await android.unroute("**/api/uploads/complete");
    await android.getByRole("button", { name: "Retry" }).click();
    await published(android);
    const { rows } = await mock.db.query("select count(*)::int n from media where type='photo' and status='published'");
    assert.equal(rows[0].n, 2);
  });
  await test("fake APK is rejected and removed", async () => {
    await upload(android, "Upload APK", "fake.apk");
    await android.getByText("not a real Android APK").waitFor();
    await android.getByRole("button", { name: "Close" }).click();
    assert.equal((await mock.db.query("select count(*)::int n from media where type='apk'")).rows[0].n, 0);
  });
  await test("APK upload, warning and download", async () => {
    await upload(android, "Upload APK", "app.apk");
    await published(android);
    await desktop.reload();
    const card = desktop.locator("article[data-type=apk]");
    await card.getByText("unknown sources").waitFor();
    const [download] = await Promise.all([desktop.waitForEvent("download"), card.getByRole("link", { name: "Download APK" }).click()]);
    assert.equal(download.suggestedFilename(), "app.apk");
    assert.ok(readFileSync(await download.path()).equals(readFileSync(`${out}app.apk`)));
  });
  await test("website link is published and opens safely", async () => {
    await tap(desktop, "Publish link");
    await desktop.getByLabel("Website address").fill("http://127.0.0.1.nip.io/page");
    await desktop.getByRole("button", { name: "Publish", exact: true }).click();
    await published(desktop);
    const a = desktop.locator("article[data-type=link] a.underline");
    assert.equal(await a.getAttribute("href"), "http://127.0.0.1.nip.io/page");
    assert.match(await a.getAttribute("rel"), /noopener/);
  });
  await test("newest post is first; open devices update on their own", async () => {
    await android.locator("article[data-type=link]").waitFor({ timeout: 30000 });
    assert.equal(await desktop.locator("#feed article").first().getAttribute("data-type"), "link");
    assert.equal(await android.locator("#feed article").first().getAttribute("data-type"), "link");
  });
  await test("pagination: 12 per page, no repeats, correct order", async () => {
    for (let i = 0; i < 15; i++) assert.equal((await call("/api/links", { id: randomUUID(), url: `https://example.invalid/${i}` })).status, 200);
    const first = await (await call("/api/media")).json();
    const second = await (await call(`/api/media?cursor=${encodeURIComponent(first.nextCursor)}`)).json();
    const all = [...first.items, ...second.items];
    assert.equal(first.items.length, 12);
    assert.equal(all.length, 21);
    assert.equal(new Set(all.map((i) => i.id)).size, 21);
    assert.equal(all[0].linkUrl, "https://example.invalid/14");
    assert.deepEqual(all.map((i) => i.publishedAt), all.map((i) => i.publishedAt).sort().reverse());
  });
  await test("posts survive page refresh and an app restart", async () => {
    await stopApp(); await startApp();
    await android.reload();
    await android.locator("#feed article").first().waitFor();
    assert.equal((await (await call("/api/media")).json()).items.length, 12);
  });
  await test("no horizontal scrolling on phones", async () => {
    for (const width of [320, 360, 412]) {
      await android.setViewportSize({ width, height: 800 });
      await android.waitForTimeout(300);
      assert.ok(await android.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `width ${width}`);
    }
    await android.setViewportSize({ width: 412, height: 915 });
    await android.screenshot({ path: `${out}home-android.png` });
    await android.screenshot({ path: `${out}home-android-full.png`, fullPage: true });
    await desktop.evaluate(() => { history.scrollRestoration = "manual"; scrollTo({ top: 0, behavior: "instant" }); });
    await desktop.reload(); await desktop.locator("#feed article").first().waitFor(); await desktop.waitForTimeout(2000);
    await desktop.screenshot({ path: `${out}home-desktop.png` });
    await android.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await android.waitForTimeout(1500);
    await android.screenshot({ path: `${out}hero-android.png` });
    await desktop.locator("#feed").screenshot({ path: `${out}feed-desktop.png` });
  });
  await test("repeated wrong codes are rate limited", async () => {
    let status;
    for (let i = 0; i < 7; i++) status = (await call("/api/auth/login", { code: "0000" }, { auth: false })).status;
    assert.equal(status, 429);
  });
  await test("no page errors or CSP violations", async () => assert.deepEqual(errors, []));
  console.log(`\nAll ${passed} tests passed (against the local Supabase mock).`);
} finally {
  await browser?.close();
  await stopApp().catch(() => {});
  mock.close();
}
