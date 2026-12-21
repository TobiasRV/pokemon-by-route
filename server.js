import http from 'http';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const LOCATIONS_DIR = path.join(DATA_DIR, 'locations');
const PUBLIC_DIR = path.join(__dirname, 'public');

await fs.mkdir(PUBLIC_DIR, { recursive: true });

const mem = { regions: null, locations: new Map() };

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'));
}

async function getRegions() {
  if (mem.regions) return mem.regions;
  const file = path.join(DATA_DIR, 'regions.json');
  try {
    const regions = await readJson(file);
    if (!Array.isArray(regions) || !regions.length) throw new Error('regions.json is empty or invalid');
    mem.regions = regions;
    return regions;
  } catch (err) {
    if (err.code === 'ENOENT') {
      const e = new Error('Local data not found. Run the scrape script first: node scripts/scrape.js');
      e.status = 503;
      throw e;
    }
    throw err;
  }
}

async function getLocation(slug) {
  if (mem.locations.has(slug)) return mem.locations.get(slug);
  const file = path.join(LOCATIONS_DIR, `${slug}.json`);
  try {
    const data = await readJson(file);
    if (!data || data.slug !== slug) throw new Error(`Invalid location data for ${slug}`);
    mem.locations.set(slug, data);
    return data;
  } catch (err) {
    if (err.code === 'ENOENT') {
      const e = new Error(`Location data not found locally for "${slug}". Run the scrape script to download it.`);
      e.status = 404;
      throw e;
    }
    throw err;
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body)
  });
  res.end(body);
}

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.avif': 'image/avif'
  })[ext] || 'application/octet-stream';
}

async function serveStatic(res, urlPath) {
  let rel = urlPath === '/' ? '/index.html' : urlPath;
  rel = decodeURIComponent(rel);
  const filePath = path.join(PUBLIC_DIR, rel);
  const normalized = path.normalize(filePath);
  if (!normalized.startsWith(PUBLIC_DIR)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  try {
    const data = await fs.readFile(normalized);
    res.writeHead(200, { 'content-type': contentTypeFor(normalized), 'cache-control': 'no-cache' });
    res.end(data);
  } catch {
    if (!path.extname(normalized)) {
      try {
        const data = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'));
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(data);
        return;
      } catch {}
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      const hasData = await fs.access(path.join(DATA_DIR, 'regions.json')).then(() => true).catch(() => false);
      return sendJson(res, 200, { ok: true, dataReady: hasData });
    }

    if (req.method === 'GET' && pathname === '/api/regions') {
      const regions = await getRegions();
      return sendJson(res, 200, { regions });
    }

    if (req.method === 'GET' && pathname.startsWith('/api/location/')) {
      const slug = pathname.replace('/api/location/', '').trim();
      if (!/^[a-z0-9-]+$/i.test(slug)) return sendJson(res, 400, { error: 'Invalid slug' });
      const data = await getLocation(slug);
      return sendJson(res, 200, data);
    }

    // Optional: reload in-memory cache after re-scraping without restarting
    if (req.method === 'POST' && pathname === '/api/reload') {
      mem.regions = null;
      mem.locations.clear();
      const regions = await getRegions();
      return sendJson(res, 200, { ok: true, regions: regions.length });
    }

    if (req.method === 'GET') {
      return await serveStatic(res, pathname);
    }

    res.writeHead(405);
    res.end('Method not allowed');
  } catch (err) {
    console.error(err);
    sendJson(res, err.status || 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`Pokemon by Route running at http://localhost:${PORT}`);
  console.log(`Serving local data from ${path.relative(__dirname, DATA_DIR)}/`);
});
