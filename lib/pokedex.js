import fs from 'fs/promises';
import path from 'path';

const LOCATIONS_URL = 'https://pokemondb.net/location';

export function decodeHtml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

export function stripTags(str) {
  return decodeHtml(String(str || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '));
}

function extractAttr(tag, attr) {
  const m = tag.match(new RegExp(`${attr}="([^"]*)"`, 'i')) || tag.match(new RegExp(`${attr}='([^']*)'`, 'i'));
  return m ? decodeHtml(m[1]) : null;
}

export async function fetchText(url) {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) PokemonRouteMap/1.0',
      'accept-language': 'en-US,en;q=0.9'
    }
  });
  if (!res.ok) throw new Error(`Fetch failed ${res.status} for ${url}`);
  return await res.text();
}

export function parseRegions(html) {
  const known = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'hisui', 'paldea'];
  const regions = [];

  for (const key of known) {
    const name = key.charAt(0).toUpperCase() + key.slice(1);
    const locations = [];
    const seen = new Set();

    const re = new RegExp(`<a\\s+href="\\/location\\/(${key}-[^"]+)"[^>]*>([\\s\\S]*?)<\\/a>`, 'gi');
    let m;
    while ((m = re.exec(html))) {
      const slug = m[1];
      const locName = stripTags(m[2]);
      if (!slug || !locName || seen.has(slug)) continue;
      if (locName.length < 2) continue;
      seen.add(slug);
      locations.push({ slug, name: locName, url: `https://pokemondb.net/location/${slug}` });
    }

    if (locations.length) {
      regions.push({ key, name, locations });
    }
  }

  if (!regions.length) throw new Error('Could not parse regions from pokemondb');
  return regions;
}

function parseEncounterTable(tableHtml) {
  const encounters = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  let currentStatus = null;

  while ((rowMatch = rowRe.exec(tableHtml))) {
    const row = rowMatch[1];

    const statusMatch = row.match(/<th[^>]*class="[^"]*cell-loc-status[^"]*"[^>]*>([\s\S]*?)<\/th>/i);
    if (statusMatch) {
      currentStatus = stripTags(statusMatch[1]);
      continue;
    }

    const nameMatch = row.match(/<a[^>]*class="[^"]*ent-name[^"]*"[^>]*href="\/pokedex\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!nameMatch) continue;

    const pokemonSlug = decodeHtml(nameMatch[1]);
    const form = row.match(/<small class="text-muted">([^<]+)<\/small>/i);
    const species = stripTags(nameMatch[2]);
    const variant = form && stripTags(form[1]);
    const pokemonName = !variant ? species : variant.includes(species) ? variant : `${species} (${variant})`;

    const iconMatch = row.match(/<img[^>]*class="[^"]*icon-pkmn[^"]*"[^>]*>/i);
    const icon = iconMatch ? extractAttr(iconMatch[0], 'src') : null;
    const formSlug = form && icon?.match(/\/icon\/([a-z0-9-]+)\.png$/i)?.[1];
    // Some variants only have a matching icon, without separate large artwork.
    const artwork = /^(pumpkaboo-|rockruff-own-tempo)/.test(formSlug) ? pokemonSlug : formSlug || pokemonSlug;
    const image = /^squawkabilly-(blue|yellow|white)$/.test(formSlug)
      ? icon
      : `https://img.pokemondb.net/artwork/large/${artwork}.jpg`;

    const games = [];
    const gameRe = /<td[^>]*class="([^"]*cell-loc-game[^"]*)"[^>]*>([\s\S]*?)<\/td>/gi;
    let gm;
    while ((gm = gameRe.exec(row))) {
      const cls = gm[1] || '';
      const label = stripTags(gm[2]);
      if (label) games.push({ label, available: !cls.includes('cell-loc-game-blank') });
    }

    const numCells = [];
    const numRe = /<td[^>]*class="([^"]*cell-num[^"]*)"[^>]*>([\s\S]*?)<\/td>/gi;
    let nm;
    while ((nm = numRe.exec(row))) {
      const cellHtml = nm[2];
      const cellText = stripTags(cellHtml);
      const hasRarity = /icon-rarity/i.test(cellHtml);
      numCells.push({ text: cellText, hasRarity });
    }

    let rate = null;
    let level = null;
    for (const cell of numCells) {
      if (cell.hasRarity) {
        rate = cell.text;
      } else if (cell.text === '—' || /^\d+(-\d+)?$/.test(cell.text)) {
        if (level === null) level = cell.text;
      } else if (cell.text && !rate) {
        rate = cell.text;
      }
    }
    if (!rate && !level && numCells.length === 1) {
      level = numCells[0].text;
    }

    const details = [];
    const iconLocRe = /<img[^>]*class="[^"]*icon-loc[^"]*"[^>]*>/gi;
    let im;
    while ((im = iconLocRe.exec(row))) {
      const alt = extractAttr(im[0], 'alt') || extractAttr(im[0], 'title');
      if (/^(Common|Uncommon|Rare|Limited)$/i.test(alt)) {
        rate ||= alt;
        continue;
      }
      if (alt && !details.includes(alt)) details.push(alt);
    }

    const tds = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(x => x[1]);
    let detailText = null;
    if (tds.length) {
      const last = tds[tds.length - 1];
      const lastText = stripTags(last.replace(/<img[^>]*>/gi, ' '));
      if (lastText && !/^\d+(-\d+)?$/.test(lastText) && !/^\d+%$/.test(lastText) && !/^(common|uncommon|rare|limited|one)$/i.test(lastText)) {
        if (!/ent-name/i.test(last)) {
          detailText = lastText;
        }
      }
    }

    encounters.push({
      pokemonName,
      pokemonSlug,
      image,
      icon,
      games,
      rate: rate || '—',
      level: level || '—',
      details,
      detailText,
      status: currentStatus
    });
  }

  return encounters;
}

export function parseLocation(html, slug) {
  const titleMatch = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).replace(/\s*\(location\)\s*$/i, '').trim() : slug;
  const name = title;

  const sections = [];
  const h2Re = /<h2[^>]*id="(gen\d+)(?:_[^"]+)?"[^>]*>([\s\S]*?)<\/h2>/gi;
  const h2Matches = [];
  let m;
  while ((m = h2Re.exec(html))) {
    h2Matches.push({ index: m.index, end: m.index + m[0].length, id: m[1], text: stripTags(m[2]) });
  }

  for (let i = 0; i < h2Matches.length; i++) {
    const h2 = h2Matches[i];
    const genMatch = h2.text.match(/Generation\s+(\d+)/i) || h2.id.match(/gen(\d+)/i);
    if (!genMatch) continue;
    const generation = Number(genMatch[1]);
    const blockEnd = i + 1 < h2Matches.length ? h2Matches[i + 1].index : html.length;
    const block = html.slice(h2.end, blockEnd);

    // Multi-area pages repeat a generation for each floor or sector.
    const area = h2.text.replace(/^Generation\s+\d+\s*(?:-\s*)?/i, '');
    let section = sections.find((s) => s.generation === generation);
    if (!section) {
      section = { generation, methods: [] };
      sections.push(section);
    }

    const h3Re = /<h3[^>]*>([\s\S]*?)<\/h3>/gi;
    const h3s = [];
    let h3m;
    while ((h3m = h3Re.exec(block))) {
      h3s.push({ index: h3m.index, end: h3m.index + h3m[0].length, name: stripTags(h3m[1]) });
    }

    for (let j = 0; j < h3s.length; j++) {
      const h3 = h3s[j];
      const methodEnd = j + 1 < h3s.length ? h3s[j + 1].index : block.length;
      const methodBlock = block.slice(h3.end, methodEnd);

      const tableRe = /<table[^>]*class="[^"]*data-table[^"]*"[^>]*>([\s\S]*?)<\/table>/gi;
      let tm;
      const encounters = [];
      while ((tm = tableRe.exec(methodBlock))) {
        encounters.push(...parseEncounterTable(tm[1]));
      }

      if (encounters.length) {
        const methodName = area ? `${area} · ${h3.name}` : h3.name;
        section.methods.push({ name: methodName, encounters });
      }
    }

  }

  const data = { slug, name, url: `https://pokemondb.net/location/${slug}`, sections: sections.filter(s => s.methods.length) };
  const expected = (html.match(/<td\b[^>]*\bcell-name\b/gi) || []).length;
  const parsed = data.sections.reduce((total, s) =>
    total + s.methods.reduce((count, m) => count + m.encounters.length, 0), 0);
  if (expected && parsed !== expected) {
    throw new Error(`${slug}: parsed ${parsed} of ${expected} encounter rows`);
  }
  return data;
}

export function hasEncounters(data) {
  return data?.sections?.some(s => s.methods?.some(m => m.encounters?.length > 0)) ?? false;
}

export async function fetchRegions() {
  const html = await fetchText(LOCATIONS_URL);
  return parseRegions(html);
}

export async function fetchLocation(slug) {
  const url = `https://pokemondb.net/location/${slug}`;
  const html = await fetchText(url);
  const data = parseLocation(html, slug);
  if (!hasEncounters(data)) throw new Error(`${slug}: no encounters found, check source format`);
  return data;
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

export async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export async function writeJson(filePath, data) {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, JSON.stringify(data), 'utf8');
}

export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  let active = 0;

  return await new Promise((resolve, reject) => {
    const launch = () => {
      while (active < limit && next < items.length) {
        const idx = next++;
        active++;
        Promise.resolve(fn(items[idx], idx))
          .then((val) => {
            results[idx] = val;
            active--;
            if (next >= items.length && active === 0) resolve(results);
            else launch();
          })
          .catch(reject);
      }
      if (next >= items.length && active === 0) resolve(results);
    };
    launch();
  });
}
