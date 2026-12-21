import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocation } from '../lib/pokedex.js';

const table = `
  <h3>Walking</h3>
  <table class="data-table"><tbody>
    <tr><th class="cell-loc-status">Swarm</th></tr>
    <tr>
      <td><a class="ent-name" href="/pokedex/pidgey">Pidgey</a></td>
      <td class="cell-loc-game cell-loc-game-HG4">HG</td>
      <td class="cell-loc-game cell-loc-game-blank">SS</td>
      <td><img class="icon-loc" alt="Day"></td>
      <td><img class="icon-loc" alt="Common"></td>
      <td class="cell-num">3-4</td><td></td>
    </tr>
  </tbody></table>`;

test('keeps both areas under one generation and separates rarity from time', () => {
  const { sections } = parseLocation(`
    <h2 id="gen4_North">Generation 4 - North</h2>${table}
    <h2 id="gen4_South">Generation 4 - South</h2>${table}
    <h2 id="gen2">Generation 2</h2>${table}`, 'kanto-route-2');
  assert.deepEqual(sections.map(s => s.generation), [4, 2]);
  assert.deepEqual(sections[0].methods.map(m => m.name), ['North · Walking', 'South · Walking']);
  assert.equal(sections[1].methods[0].name, 'Walking');
  const [row] = sections[0].methods[0].encounters;
  assert.equal(row.rate, 'Common');
  assert.equal(row.level, '3-4');
  assert.equal(row.status, 'Swarm');
  assert.deepEqual(row.details, ['Day']);
  assert.deepEqual(row.games, [{ label: 'HG', available: true }, { label: 'SS', available: false }]);
});

test('keeps regional forms and handles unspecified levels', () => {
  const { sections } = parseLocation(`
    <h2 id="gen7_City">Generation 7 - City</h2>
    <h3>Trade</h3><table class="data-table"><tr>
      <td><img class="icon-pkmn" src="/icon/vulpix-alolan.png">
        <a class="ent-name" href="/pokedex/vulpix">Vulpix</a>
        <small class="text-muted">Alolan Vulpix</small></td>
      <td class="cell-num"><span class="icon-rarity">1</span></td>
      <td class="cell-num">&mdash;</td><td>Trade Vulpix</td>
    </tr></table>`, 'kanto-celadon-city');
  const [row] = sections[0].methods[0].encounters;
  assert.equal(row.pokemonName, 'Alolan Vulpix');
  assert.match(row.image, /vulpix-alolan\.jpg$/);
  assert.equal(row.level, '—');
  assert.equal(row.rate, '1');
  assert.equal(row.detailText, 'Trade Vulpix');
});

test('rejects encounter rows missed by a changed page layout', () => {
  const page = table.replace('<td>', '<td class="cell-name">');
  assert.throws(() => parseLocation(page, 'kanto-pokemon-mansion'), /parsed 0 of 1/);
});
