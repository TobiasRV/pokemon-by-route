import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const LOCATIONS_DIR = path.join(DATA_DIR, 'locations');
const IMAGES_DIR = path.join(ROOT, 'public', 'images');

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const concurrencyArg = process.argv.find((a) => a.startsWith('--concurrency='));
const concurrency = Math.max(1, Number(concurrencyArg?.split('=')[1]) || 8);

const MAP_IMAGES = [
  { url: 'https://archives.bulbagarden.net/media/upload/2/25/LGPE_Kanto_Map.png', name: 'kanto-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/6/64/HGSS_Johto_Map.png', name: 'johto-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/8/85/ORAS_Hoenn_Map.png', name: 'hoenn-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/0/08/Sinnoh_BDSP_artwork.png', name: 'sinnoh-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/f/fc/Unova_B2W2_alt.png', name: 'unova-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/8/8a/Kalos_alt.png', name: 'kalos-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/3/38/Alola_USUM_artwork.png', name: 'alola-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/c/ce/Galar_artwork.png', name: 'galar-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/2/22/Legends_Arceus_Hisui.png', name: 'hisui-map.png' },
  { url: 'https://archives.bulbagarden.net/media/upload/f/fd/Paldea_artwork.png', name: 'paldea-map.png' },
];

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function ensureDir(dir) { await fs.mkdir(dir, { recursive: true }); }

async function exists(filePath) {
  try { await fs.access(filePath); return true; } catch { return false; }
}

async function download(url, dest) {
  if (!force && await exists(dest)) return { skipped: true };

  const res = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) PokemonRouteMap/1.0 (local educational project)',
      'accept': 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8'
    }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 100) throw new Error(`Suspiciously small file (${buf.length} bytes) for ${url}`);
  await ensureDir(path.dirname(dest));
  const tmp = dest + '.tmp';
  await fs.writeFile(tmp, buf);
  await fs.rename(tmp, dest);
  return { skipped: false, bytes: buf.length };
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  let active = 0;
  return await new Promise((resolve, reject) => {
    const launch = () => {
      while (active < limit && next < items.length) {
        const idx = next++;
        active++;
        Promise.resolve(fn(items[idx], idx))
          .then((val) => { results[idx] = val; active--; (next >= items.length && active === 0) ? resolve(results) : launch(); })
          .catch(reject);
      }
      if (next >= items.length && active === 0) resolve(results);
    };
    launch();
  });
}

function localPathForPokemonImage(url) {
  // artwork: https://img.pokemondb.net/artwork/large/{slug}.jpg
  const art = url.match(/\/artwork\/large\/([^\/?#]+)$/i);
  if (art) return { rel: `/images/artwork/${art[1]}`, dest: path.join(IMAGES_DIR, 'artwork', art[1]) };
  // icon: https://img.pokemondb.net/sprites/scarlet-violet/icon/{slug}.png
  const icon = url.match(/\/sprites\/[^\/]+\/icon\/([^\/?#]+)$/i);
  if (icon) return { rel: `/images/icons/${icon[1]}`, dest: path.join(IMAGES_DIR, 'icons', icon[1]) };
  return null;
}

async function main() {
  // Ensure data exists in public/data (migrated earlier) or fallback to data/
  let dataDir = DATA_DIR;
  let locationsDir = LOCATIONS_DIR;
  try {
    await fs.access(locationsDir);
  } catch {
    dataDir = path.join(ROOT, 'data');
    locationsDir = path.join(dataDir, 'locations');
  }

  const locationFiles = (await fs.readdir(locationsDir)).filter(f => f.endsWith('.json')).sort();
  console.log(`Found ${locationFiles.length} location files in ${path.relative(ROOT, locationsDir)}`);

  const artwork = new Map(); // url -> local
  const icons = new Map();

  for (const file of locationFiles) {
    const full = path.join(locationsDir, file);
    const data = JSON.parse(await fs.readFile(full, 'utf8'));
    for (const section of data.sections || []) {
      for (const method of section.methods || []) {
        for (const enc of method.encounters || []) {
          if (enc.image) {
            const m = localPathForPokemonImage(enc.image);
            if (m) artwork.set(enc.image, m);
          }
          if (enc.icon) {
            const m = localPathForPokemonImage(enc.icon);
            if (m) icons.set(enc.icon, m);
          }
        }
      }
    }
  }

  console.log(`Unique artwork images: ${artwork.size}`);
  console.log(`Unique icon images: ${icons.size}`);
  console.log(`Map images: ${MAP_IMAGES.length}`);

  const downloads = [
    ...[...artwork.entries()].map(([url, m]) => ({ url, ...m, kind: 'artwork' })),
    ...[...icons.entries()].map(([url, m]) => ({ url, ...m, kind: 'icon' })),
    ...MAP_IMAGES.map((m) => ({ url: m.url, rel: `/images/maps/${m.name}`, dest: path.join(IMAGES_DIR, 'maps', m.name), kind: 'map' })),
  ];

  let done = 0, skipped = 0, failed = 0;
  const failures = [];

  await mapLimit(downloads, concurrency, async (item) => {
    try {
      const res = await download(item.url, item.dest);
      done++;
      if (res.skipped) skipped++;
      if (done % 100 === 0 || done === downloads.length) {
        console.log(`[${done}/${downloads.length}] downloaded (${skipped} skipped, ${failed} failed)`);
      }
    } catch (err) {
      done++;
      failed++;
      failures.push({ url: item.url, error: err.message });
      console.error(`FAILED: ${item.url} -> ${err.message}`);
    }
  });

  console.log(`\nDownloads done. total=${downloads.length} skipped=${skipped} failed=${failed}`);

  // Rewrite location JSON files to local paths
  console.log('Rewriting location JSON files to local image paths...');
  let rewritten = 0;
  for (const file of locationFiles) {
    const full = path.join(locationsDir, file);
    const data = JSON.parse(await fs.readFile(full, 'utf8'));
    let changed = false;
    for (const section of data.sections || []) {
      for (const method of section.methods || []) {
        for (const enc of method.encounters || []) {
          if (enc.image) {
            const m = localPathForPokemonImage(enc.image);
            if (m) { enc.image = m.rel; changed = true; }
          }
          if (enc.icon) {
            const m = localPathForPokemonImage(enc.icon);
            if (m) { enc.icon = m.rel; changed = true; }
          }
        }
      }
    }
    if (changed) {
      await fs.writeFile(full, JSON.stringify(data), 'utf8');
      rewritten++;
    }
  }
  console.log(`Rewritten ${rewritten} location files.`);

  const manifest = {
    generatedAt: new Date().toISOString(),
    total: downloads.length,
    artwork: artwork.size,
    icons: icons.size,
    maps: MAP_IMAGES.length,
    skipped,
    failed,
    failures
  };
  await ensureDir(dataDir);
  await fs.writeFile(path.join(dataDir, 'images-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Manifest written to ${path.relative(ROOT, path.join(dataDir, 'images-manifest.json'))}`);

  if (failures.length) {
    console.log('\nFailures:');
    for (const f of failures) console.log(` - ${f.url}: ${f.error}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
