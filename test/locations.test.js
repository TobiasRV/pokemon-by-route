import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { hasEncounters } from '../lib/pokedex.js';

const root = new URL('../public/', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));

test('every indexed location has encounters and local images', () => {
  const images = new Set();
  for (const region of read('data/regions.json')) {
    for (const { slug } of region.locations) {
      const location = read(`data/locations/${slug}.json`);
      assert.equal(location.slug, slug);
      assert.ok(hasEncounters(location), slug);
      const generations = location.sections.map(s => s.generation);
      assert.equal(new Set(generations).size, generations.length, slug);
      for (const section of location.sections) {
        for (const method of section.methods) {
          for (const row of method.encounters) {
            images.add(row.image);
            images.add(row.icon);
          }
        }
      }
    }
  }
  for (const path of images) {
    assert.match(path, /^\/images\//);
    assert.ok(existsSync(new URL(path.slice(1), root)), path);
  }
});

test('Pokémon Mansion retains the shared floors and basement in generation 3', () => {
  const data = read('data/locations/kanto-pokemon-mansion.json');
  const gen3 = data.sections.find(s => s.generation === 3);
  assert.ok(gen3.methods.some(m => m.name.startsWith('1F/2F/3F') && m.encounters.length));
  assert.ok(gen3.methods.some(m => m.name.startsWith('B1F') && m.encounters.length));
});
