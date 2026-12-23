// Local preview server — mimics Vercel's static hosting + /api functions.
// Usage: npm run dev  (reads NOTION_TOKEN from .env.local)

const http = require("http");
const fs   = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PORT = process.env.PORT || 3000;

// Load .env.local / .env into process.env
for (const file of [".env.local", ".env"]) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
}

// Rewrites from vercel.json, e.g. /games/:slug -> /api/game-page?slug=:slug
const rewrites = (JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")).rewrites || [])
  .map(r => {
    const keys = [];
    const re = new RegExp("^" + r.source.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "$");
    return { re, keys, destination: r.destination };
  });

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
};

function applyRewrites(url) {
  for (const { re, keys, destination } of rewrites) {
    const m = url.pathname.match(re);
    if (!m) continue;
    let dest = destination;
    keys.forEach((k, i) => { dest = dest.replace(":" + k, encodeURIComponent(decodeURIComponent(m[i + 1]))); });
    const next = new URL(dest, url.origin);
    url.searchParams.forEach((v, k) => { if (!next.searchParams.has(k)) next.searchParams.set(k, v); });
    return next;
  }
  return url;
}

function wrapRes(res) {
  res.status = code => { res.statusCode = code; return res; };
  res.json   = obj  => {
    if (!res.getHeader("Content-Type")) res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(obj)); return res;
  };
  res.send   = body => {
    if (typeof body === "object" && !Buffer.isBuffer(body)) return res.json(body);
    res.end(body); return res;
  };
  return res;
}

async function handleApi(name, url, req, res) {
  const file = path.join(ROOT, "api", name + ".js");
  if (!fs.existsSync(file)) return false;
  delete require.cache[require.resolve(file)]; // pick up edits without restarting
  req.query = Object.fromEntries(url.searchParams);
  try {
    await require(file)(req, wrapRes(res));
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.statusCode = 500;
    res.end("Error: " + err.message);
  }
  return true;
}

function serveStatic(url, res) {
  let p = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
  if (!p.startsWith(ROOT)) return false;
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "index.html");
  if (!fs.existsSync(p) && fs.existsSync(p + ".html")) p += ".html";
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) return false;
  res.setHeader("Content-Type", TYPES[path.extname(p).toLowerCase()] || "application/octet-stream");
  res.setHeader("Cache-Control", "no-store");
  fs.createReadStream(p).pipe(res);
  return true;
}

http.createServer(async (req, res) => {
  const url = applyRewrites(new URL(req.url, `http://${req.headers.host}`));
  const api = url.pathname.match(/^\/api\/([\w-]+)\/?$/);
  if (api && await handleApi(api[1], url, req, res)) return;
  if (serveStatic(url, res)) return;
  res.statusCode = 404;
  res.end("Not found");
}).listen(PORT, () => {
  console.log(`The Bones Zone preview running at http://localhost:${PORT}`);
  if (!process.env.NOTION_TOKEN) console.log("Warning: NOTION_TOKEN not set — reviews won't load");
});
