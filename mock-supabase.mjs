// Local stand-in for Supabase, for testing only. It runs the REAL SQL in supabase-setup.sql on an
// in-process Postgres (PGlite) and imitates the Storage HTTP API (signed URLs + resumable upload).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import http from "node:http";
import { randomUUID } from "node:crypto";

export async function startMock(port) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);`);
  for (const f of ["supabase-setup.sql"]) {
    const sql = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    await db.exec(sql);
    await db.exec(sql); // must be safe to run twice
  }
  const buckets = Object.fromEntries((await db.query("select * from storage.buckets")).rows.map((b) => [b.id, b]));
  const objects = new Map(), tus = new Map(), tokens = new Map();
  const state = { db, objects, buckets, failNextPatch: 0, patches: 0 };

  const server = http.createServer(async (req, res) => {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "*");
    res.setHeader("access-control-allow-methods", "GET,POST,PATCH,HEAD,DELETE,OPTIONS");
    res.setHeader("access-control-expose-headers", "location,upload-offset,upload-length,tus-resumable");
    res.setHeader("tus-resumable", "1.0.0");
    const send = (status, data, headers = {}) => {
      res.writeHead(status, data === undefined ? headers : { "content-type": "application/json", ...headers });
      res.end(data === undefined ? undefined : JSON.stringify(data));
    };
    if (req.method === "OPTIONS") return send(204);
    const chunks = [];
    try { for await (const c of req) chunks.push(c); } catch { return; }
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    const p = decodeURIComponent(url.pathname);
    let m;
    try {
      if ((m = p.match(/^\/rest\/v1\/rpc\/(\w+)$/))) {
        const args = raw.length ? JSON.parse(raw) : {};
        const names = Object.keys(args);
        const out = await db.query(`select * from public.${m[1]}(${names.map((n, i) => `${n} => $${i + 1}`)})`, names.map((n) => args[n]));
        const scalar = out.fields.length === 1 && out.fields[0].name === m[1];
        return send(200, scalar ? out.rows[0][m[1]] : out.rows);
      }
      // resumable upload
      if (p === "/storage/v1/upload/resumable/sign" && req.method === "POST") {
        if (req.headers.apikey !== "test-public") return send(401, { message: "No API key found" });
        const meta = Object.fromEntries(req.headers["upload-metadata"].split(",").map((x) => { const [k, v] = x.split(" "); return [k, Buffer.from(v ?? "", "base64").toString()]; }));
        const key = `${meta.bucketName}/${meta.objectName}`;
        const size = Number(req.headers["upload-length"]);
        if (tokens.get(req.headers["x-signature"]) !== key) return send(403, { message: "bad signature" });
        const b = buckets[meta.bucketName];
        if (size > Number(b.file_size_limit)) return send(413, { message: "too large" });
        if (!b.allowed_mime_types.includes(meta.contentType)) return send(415, { message: "mime" });
        const id = randomUUID();
        const u = { key, size, type: meta.contentType, data: Buffer.from(raw), token: req.headers["x-signature"] };
        tus.set(id, u);
        if (u.data.length === size) objects.set(key, u);
        return send(201, undefined, { location: `http://127.0.0.1:${port}/storage/v1/upload/resumable/sign/${id}`, "upload-offset": String(u.data.length) });
      }
      if ((m = p.match(/^\/storage\/v1\/upload\/resumable\/sign\/(.+)$/))) {
        const u = tus.get(m[1]);
        if (!u) return send(404, { message: "no upload" });
        if (tokens.get(req.headers["x-signature"]) !== u.key) return send(403, { message: "bad signature" });
        if (req.method === "PATCH") {
          state.patches++;
          if (state.failNextPatch > 0) { state.failNextPatch--; return req.socket.destroy(); }
          if (Number(req.headers["upload-offset"]) !== u.data.length) return send(409, { message: "offset" });
          u.data = Buffer.concat([u.data, raw]);
          if (u.data.length === u.size) objects.set(u.key, u);
          return send(204, undefined, { "upload-offset": String(u.data.length) });
        }
        return send(200, undefined, { "upload-offset": String(u.data.length), "upload-length": String(u.size), "cache-control": "no-store" });
      }
      if ((m = p.match(/^\/storage\/v1\/object\/upload\/sign\/(.+)$/))) {
        const token = randomUUID();
        tokens.set(token, m[1]);
        return send(200, { url: `/object/upload/sign/${m[1]}?token=${token}` });
      }
      if ((m = p.match(/^\/storage\/v1\/object\/info\/(.+)$/))) {
        const o = objects.get(m[1]);
        return o ? send(200, { size: o.data.length, content_type: o.type }) : send(400, { statusCode: "404", error: "not_found", message: "Object not found" });
      }
      if ((m = p.match(/^\/storage\/v1\/object\/sign\/(.+)$/))) {
        const sign = (key) => { const t = randomUUID(); tokens.set(t, `get:${key}`); return `/object/sign/${key}?token=${t}`; };
        if (req.method === "POST") {
          const b = JSON.parse(raw);
          return b.paths ? send(200, b.paths.map((path) => ({ path, error: null, signedURL: sign(`${m[1]}/${path}`) }))) : send(200, { signedURL: sign(m[1]) });
        }
        const o = objects.get(m[1]);
        if (!o || tokens.get(url.searchParams.get("token")) !== `get:${m[1]}`) return send(400, { message: "invalid" });
        const headers = { "content-type": o.type, "accept-ranges": "bytes" };
        if (url.searchParams.get("download")) headers["content-disposition"] = `attachment; filename="${url.searchParams.get("download")}"`;
        const r = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
        if (r) {
          const a = Number(r[1]), z = Math.min(r[2] ? Number(r[2]) : o.data.length - 1, o.data.length - 1);
          res.writeHead(206, { ...headers, "content-range": `bytes ${a}-${z}/${o.data.length}`, "content-length": z - a + 1 });
          return res.end(o.data.subarray(a, z + 1));
        }
        res.writeHead(200, { ...headers, "content-length": o.data.length });
        return res.end(o.data);
      }
      if ((m = p.match(/^\/storage\/v1\/object\/([\w-]+)$/)) && req.method === "DELETE") {
        for (const path of JSON.parse(raw).prefixes) objects.delete(`${m[1]}/${path}`);
        return send(200, []);
      }
      send(404, { message: `mock: unknown ${req.method} ${p}` });
    } catch (e) {
      console.error("mock", e.message);
      send(500, { message: e.message });
    }
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  state.close = () => { server.closeAllConnections(); server.close(); };
  return state;
}
