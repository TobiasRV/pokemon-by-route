import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import { fetchRegions, fetchLocation, hasEncounters, writeJson, readJsonIfExists, ensureDir, mapLimit } from '../lib/pokedex.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const LOCATIONS_DIR = path.join(DATA_DIR, 'locations');

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const onlyArg = process.argv.find((a) => a.startsWith('--region='));
const onlyRegion = onlyArg ? onlyArg.split('=')[1]?.trim().toLowerCase() : null;
const concurrencyArg = process.argv.find((a) => a.startsWith('--concurrency='));
const concurrency = Math.max(1, Number(concurrencyArg?.split('=')[1]) || 4);

await ensureDir(DATA_DIR);
await ensureDir(LOCATIONS_DIR);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log('Fetching regions...');
  const regions = await fetchRegions();
  const filtered = onlyRegion ? regions.filter((r) => r.key === onlyRegion) : regions;
  if (!filtered.length) {
    throw new Error(`Region not found: ${onlyRegion}`);
  }

  await writeJson(path.join(DATA_DIR, 'regions.json'), filtered);
  console.log(`Saved ${filtered.length} regions to data/regions.json`);

  let total = 0;
  let done = 0;
  let skipped = 0;
  let failed = 0;

  const jobs = [];
  for (const region of filtered) {
    for (const loc of region.locations) {
      jobs.push({ region: region.key, slug: loc.slug, name: loc.name });
    }
  }
  total = jobs.length;

  console.log(`Scraping ${total} locations (concurrency=${concurrency}, force=${force})...`);

  await mapLimit(jobs, concurrency, async (job) => {
    const outFile = path.join(LOCATIONS_DIR, `${job.slug}.json`);
    if (!force) {
      const existing = await readJsonIfExists(outFile);
      if (existing?.slug === job.slug && hasEncounters(existing)) {
        skipped++;
        done++;
        if (done % 25 === 0 || done === total) {
          console.log(`[${done}/${total}] skipped existing (${skipped} skipped, ${failed} failed)`);
        }
        return;
      }
    }

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const data = await fetchLocation(job.slug);
        await writeJson(outFile, data);
        done++;
        if (done % 10 === 0 || done === total) {
          console.log(`[${done}/${total}] saved ${job.slug}`);
        }
        return;
      } catch (err) {
        if (attempt === maxAttempts) {
          failed++;
          done++;
          console.error(`[${done}/${total}] FAILED ${job.slug}: ${err.message}`);
          return;
        }
        const wait = 400 * attempt;
        console.warn(`Retry ${attempt}/${maxAttempts - 1} for ${job.slug} in ${wait}ms...`);
        await sleep(wait);
      }
    }
  });

  // Write a manifest for quick checks
  const manifest = {
    generatedAt: new Date().toISOString(),
    regions: filtered.map((r) => ({ key: r.key, name: r.name, locations: r.locations.length })),
    totalLocations: total,
    skipped,
    failed,
    concurrency,
    force
  };
  await writeJson(path.join(DATA_DIR, 'manifest.json'), manifest);

  console.log('---');
  console.log(`Done. total=${total} skipped=${skipped} failed=${failed}`);
  console.log(`Data saved in ${path.relative(ROOT, DATA_DIR)}/`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
