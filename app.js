const state = {
  regions: [],
  regionKey: null,
  locations: [],
  selectedSlug: null,
  locationData: null,
  selectedGeneration: null,
};

const els = {
  layout: document.querySelector('.layout'),
  regionOptions: document.getElementById('region-options'),
  status: document.getElementById('status-pill'),
  regionSelect: document.getElementById('region-select'),
  locationSearch: document.getElementById('location-search'),
  locationList: document.getElementById('location-list'),
  locationCount: document.getElementById('location-count'),
  mapTitle: document.getElementById('map-title'),
  mapSubtitle: document.getElementById('map-subtitle'),
  mapCanvas: document.getElementById('map-canvas'),
  mapTooltip: document.getElementById('map-tooltip'),
  genSelect: document.getElementById('gen-select'),
  resultsTitle: document.getElementById('results-title'),
  resultsSubtitle: document.getElementById('results-subtitle'),
  resultsMeta: document.getElementById('results-meta'),
  resultsContent: document.getElementById('results-content'),
};

function setStatus(text, kind = '') {
  if (!els.status) return;
  els.status.textContent = text;
  els.status.className = `pill ${kind}`.trim();
}

// JSON paths start at /images/ even when Pages serves the site under /repo/.
function imagePath(path) {
  return escapeHtml((path || '').replace(/^\/images\//, './images/'));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugToLabel(slug, regionKey) {
  return slug
    .replace(new RegExp(`^${regionKey}-`, 'i'), '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function locationType(name) {
  const n = name.toLowerCase();
  if (/^route\s/.test(n)) return 'route';
  if (/city|town|village|island$/.test(n)) return 'city';
  return 'landmark';
}

function mapCircle(key, x, y, radius) {
  return [key, x - radius, y - radius, 2 * radius, 2 * radius, 'circle'];
}

// Build a rotated strip along the road between two marker centers.
function mapSegment(key, x1, y1, x2, y2, width = 48) {
  const scale = width / (2 * Math.hypot(x2 - x1, y2 - y1));
  const dx = (y2 - y1) * scale;
  const dy = (x1 - x2) * scale;
  const x = Math.min(x1, x2) - Math.abs(dx);
  const y = Math.min(y1, y2) - Math.abs(dy);
  const corners = [[x1 + dx, y1 + dy], [x2 + dx, y2 + dy], [x2 - dx, y2 - dy], [x1 - dx, y1 - dy]];
  return [key, x, y, Math.abs(x2 - x1) + 2 * Math.abs(dx), Math.abs(y2 - y1) + 2 * Math.abs(dy),
    corners.map(([px, py]) => [px - x, py - y])];
}

// Offset both sides of the centerline, joining bends into one clickable polygon.
function mapPath(key, points, width = 36) {
  const normals = points.slice(1).map(([x, y], i) => {
    const dx = x - points[i][0];
    const dy = y - points[i][1];
    const length = Math.hypot(dx, dy);
    return [-dy / length, dx / length];
  });
  const edge = (side) => points.map(([x, y], i) => {
    const [ax, ay] = normals[i - 1] ?? normals[0];
    const [bx, by] = normals[i] ?? normals.at(-1);
    const scale = side * width / (2 * (1 + ax * bx + ay * by));
    return [x + (ax + bx) * scale, y + (ay + by) * scale];
  });
  const polygon = [...edge(1), ...edge(-1).reverse()];
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return [key, left, top, Math.max(...xs) - left, Math.max(...ys) - top,
    polygon.map(([x, y]) => [x - left, y - top])];
}

const REGION_MAPS = {
  kanto: {
    image: './images/maps/kanto-labeled.jpg',
    size: [1200, 900],
    // Hit areas in source pixels [left, top, width, height] on the 1200 × 900 map.
    boxes: [
      ['kanto-route-1', 250, 550, 50, 100],
      ['kanto-route-2', 250, 445, 50, 55],
      ['kanto-route-3', 300, 300, 200, 50],
      ['kanto-route-4', 545, 250, 205, 50],
      ['kanto-route-5', 750, 305, 50, 95],
      ['kanto-route-6', 750, 450, 50, 100],
      ['kanto-route-7', 650, 400, 100, 50],
      ['kanto-route-8', 800, 400, 150, 50],
      ['kanto-route-9', 805, 250, 145, 50],
      ['kanto-route-10', 950, 345, 50, 55],
      ['kanto-route-11', 845, 550, 105, 50],
      ['kanto-route-12', 950, 455, 50, 195],
      ['kanto-route-13', 850, 650, 120, 50],
      ['kanto-route-14', 800, 650, 50, 100],
      ['kanto-route-15', 705, 700, 95, 50],
      ['kanto-route-16', 400, 400, 200, 50],
      ['kanto-route-17', 400, 450, 50, 250],
      ['kanto-route-18', 400, 700, 250, 50],
      ['kanto-route-19', 650, 755, 50, 45],
      ['kanto-route-20', 305, 800, 395, 50],
      ['kanto-route-21', 250, 700, 50, 100],
      ['kanto-route-22', 150, 500, 100, 50],
      ['kanto-route-23', 150, 345, 50, 155],
      ['kanto-route-24', 750, 150, 50, 100],
      ['kanto-route-25', 800, 150, 100, 50],
      ['kanto-indigo-plateau', 150, 250, 50, 50],
      ['kanto-pewter-city', 250, 300, 50, 50],
      ['kanto-cerulean-city', 750, 250, 50, 50],
      ['kanto-celadon-city', 600, 400, 50, 50],
      ['kanto-saffron-city', 750, 400, 50, 50],
      ['kanto-lavender-town', 950, 400, 50, 50],
      ['kanto-viridian-city', 250, 500, 50, 50],
      ['kanto-vermilion-city', 750, 550, 50, 50],
      ['kanto-pallet-town', 250, 650, 50, 50],
      ['kanto-fuchsia-city', 650, 700, 50, 50],
      ['kanto-cinnabar-island', 250, 800, 50, 50],
      ['kanto-victory-road', 155, 305, 40, 40],
      ['kanto-mt-moon', 505, 255, 40, 40],
      ['kanto-cerulean-cave', 767, 267, 38, 38],
      ['kanto-rock-tunnel', 955, 255, 40, 40],
      ['kanto-power-plant', 955, 305, 40, 40],
      ['kanto-viridian-forest', 255, 405, 40, 40],
      ['kanto-pokemon-tower', 967, 417, 38, 38],
      ['kanto-digletts-cave', 255, 355, 40, 40],
      ['kanto-digletts-cave', 805, 555, 40, 40],
      ['kanto-safari-zone', 667, 717, 38, 38],
      ['kanto-seafoam-islands', 455, 805, 40, 40],
      ['kanto-pokemon-mansion', 267, 817, 38, 38],
    ],
  },
  johto: {
    image: './images/maps/johto-hgss.svg',
    // Keep hit areas in the original coordinate system.
    size: [538, 371],
    landmarkColor: 'verde',
    boxes: [
      // Roads first, then towns and landmarks on top.
      ['johto-route-29', 355, 269, 57, 19],
      ['johto-route-30', 333, 205, 18, 59],
      ['johto-route-31', 315, 186, 35, 19],
      ['johto-route-32', 270, 210, 19, 80],
      ['johto-route-33', 269, 309, 20, 21],
      ['johto-route-34', 208, 274, 18, 37],
      ['johto-route-35', 208, 183, 18, 40],
      ['johto-route-36', 218, 165, 46, 19],
      ['johto-route-37', 228, 148, 19, 17],
      ['johto-route-38', 162, 124, 40, 19],
      ['johto-route-39', 145, 124, 17, 37],
      ['johto-route-40', 124, 189, 19, 42],
      ['johto-route-41', 106, 230, 37, 36],
      ['johto-route-42', 253, 124, 54, 19],
      ['johto-route-43', 312, 87, 18, 32],
      ['johto-route-44', 336, 124, 54, 19],
      ['johto-route-45', 395, 147, 19, 99],
      ['johto-route-46', 374, 229, 21, 41],
      ['johto-route-47', 20, 247, 59, 40],
      ['johto-route-48', 20, 224, 40, 23],

      ['johto-new-bark-town', 412, 264, 26, 29],
      ['johto-cherrygrove-city', 307, 264, 48, 30],
      ['johto-violet-city', 264, 161, 51, 49],
      ['johto-azalea-town', 225, 306, 45, 29],
      ['johto-goldenrod-city', 161, 223, 71, 51],
      ['johto-ecruteak-city', 202, 98, 51, 50],
      ['johto-olivine-city', 141, 161, 49, 50],
      ['johto-cianwood-city', 79, 223, 27, 49],
      ['johto-mahogany-town', 307, 119, 29, 30],
      ['johto-blackthorn-city', 390, 97, 50, 51],

      ['johto-lake-of-rage', 285, 35, 73, 52],
      ['johto-national-park', 191, 149, 30, 31],
      ['johto-safari-zone-gate', 20, 185, 40, 39],
      ['johto-cliff-edge-gate', 62, 250, 17, 34],
      ['johto-cliff-cave', 41, 257, 19, 25],
      ['johto-embedded-tower', 24, 264, 17, 20],
      ['johto-whirl-islands', 124, 248, 19, 19],
      ['johto-ilex-forest', 207, 310, 19, 20],
      ['johto-slowpoke-well', 248, 310, 19, 20],
      ['johto-union-cave', 269, 290, 20, 19],
      ['johto-ruins-of-alph', 244, 185, 26, 45],
      ['johto-sprout-tower', 290, 165, 20, 20],
      ['johto-dark-cave', 332, 186, 19, 19],
      ['johto-dark-cave', 374, 227, 19, 19],
      ['johto-dark-cave', 395, 146, 19, 18],
      ['johto-burned-tower', 207, 103, 20, 20],
      ['johto-bell-tower', 228, 103, 20, 20],
      ['johto-mt-mortar', 269, 124, 20, 19],
      ['johto-team-rocket-hq', 313, 135, 17, 14],
      ['johto-ice-path', 371, 124, 19, 19],
      ['johto-dragons-den', 415, 103, 20, 20],
      ['johto-mt-silver', 493, 178, 26, 29],
    ],
  },
  hoenn: {
    image: './images/maps/hoenn-routes.png',
    size: [1920, 1080],
    subtitle: 'Pasá el mouse o tocá una localidad para ver si tiene Pokémon. También podés elegir una ruta terrestre o marítima.',
    // Shown on the map without a corresponding encounter file.
    placesWithoutData: [
      ['Oldale Town', 366, 596, 53, 54],
      ['Verdanturf Town', 366, 436, 53, 53],
      ['Mauville City', 581, 436, 107, 53],
      ['Lavaridge Town', 419, 275, 54, 53],
      ['Fallarbor Town', 312, 114, 54, 53],
    ],
    boxes: [
      // Separate spans follow bends in the same route.
      ['hoenn-route-101', 366, 650, 53, 53],
      ['hoenn-route-102', 258, 596, 108, 54],
      ['hoenn-route-103', 366, 542, 215, 54],
      ['hoenn-route-104', 151, 489, 54, 107],
      ['hoenn-route-105', 151, 596, 54, 161],
      ['hoenn-route-106', 151, 757, 54, 54],
      ['hoenn-route-106', 151, 811, 161, 54],
      ['hoenn-route-107', 312, 865, 107, 53],
      ['hoenn-route-108', 419, 865, 108, 53],
      ['hoenn-route-109', 527, 865, 107, 53],
      ['hoenn-route-109', 581, 757, 53, 108],
      ['hoenn-route-110', 581, 489, 53, 161],
      ['hoenn-route-111', 581, 167, 53, 269],
      ['hoenn-route-112', 473, 275, 108, 53],
      ['hoenn-route-113', 366, 114, 268, 53],
      ['hoenn-route-114', 205, 114, 107, 53],
      ['hoenn-route-114', 205, 167, 53, 108],
      ['hoenn-route-115', 151, 221, 54, 161],
      ['hoenn-route-116', 205, 382, 214, 54],
      ['hoenn-route-117', 419, 436, 162, 53],
      ['hoenn-route-118', 688, 436, 107, 53],
      ['hoenn-route-119', 742, 114, 53, 322],
      ['hoenn-route-120', 848, 114, 54, 214],
      ['hoenn-route-120', 902, 275, 107, 53],
      ['hoenn-route-121', 1009, 275, 108, 53],
      ['hoenn-route-122', 1009, 328, 54, 108],
      ['hoenn-route-123', 795, 436, 268, 53],

      // Eastern sea and the currents west of Pacifidlog.
      ['hoenn-route-124', 1224, 275, 215, 161],
      ['hoenn-route-125', 1439, 275, 108, 107],
      ['hoenn-route-126', 1224, 436, 215, 160],
      ['hoenn-route-127', 1439, 436, 108, 160],
      ['hoenn-route-128', 1386, 596, 214, 54],
      ['hoenn-route-129', 1386, 650, 161, 53],
      ['hoenn-route-130', 1224, 650, 162, 53],
      ['hoenn-route-131', 1117, 650, 107, 53],
      ['hoenn-route-132', 902, 650, 161, 53],
      ['hoenn-route-133', 795, 650, 107, 53],
      ['hoenn-route-134', 634, 650, 161, 53],

      ['hoenn-littleroot-town', 366, 703, 53, 54],
      ['hoenn-petalburg-city', 205, 596, 53, 54],
      ['hoenn-rustboro-city', 151, 382, 54, 107],
      ['hoenn-dewford-town', 258, 865, 54, 53],
      ['hoenn-slateport-city', 581, 650, 53, 107],
      ['hoenn-fortree-city', 795, 114, 53, 53],
      ['hoenn-lilycove-city', 1117, 275, 107, 53],
      ['hoenn-mossdeep-city', 1439, 382, 108, 54],
      ['hoenn-sootopolis-city', 1278, 489, 54, 54],
      ['hoenn-evergrande-city', 1600, 542, 54, 108],
      ['hoenn-pacifidlog-town', 1063, 650, 54, 53],
      ['hoenn-mt-pyre', 1010, 361, 52, 54],
      ['hoenn-southern-island', 567, 927, 91, 85],
    ],
  },
  sinnoh: {
    image: './images/maps/sinnoh-routes.svg',
    size: [216, 168],
    subtitle: 'Elegí una ruta, localidad o isla. Para explorar las cuevas y el subsuelo, usá la lista.',
    placesWithoutData: [
      ['Sandgem Town', 36, 143, 8, 8],
      ['Jubilife City', 29, 122, 15, 15],
      ['Floaroma Town', 36, 94, 8, 15],
      ['Hearthome City', 99, 108, 15, 15],
      ['Solaceon Town', 120, 101, 15, 8],
      ['Fight Area', 134, 52, 15, 8],
      ['Survival Area', 141, 31, 8, 8],
      ['Fullmoon Island', 6, 15, 13, 15],
      ['Pal Park / Ramanas Park', 64, 158, 8, 6],
    ],
    boxes: [
      ['sinnoh-route-201', 20, 143, 16, 8],
      ['sinnoh-route-202', 36, 137, 8, 6],
      ['sinnoh-route-203', 44, 122, 14, 8],
      ['sinnoh-route-204', 36, 109, 8, 13],
      ['sinnoh-route-205', 36, 87, 14, 7],
      ['sinnoh-route-205', 42, 73, 15, 14],
      ['sinnoh-route-205', 57, 73, 8, 8],
      ['sinnoh-route-206', 64, 87, 8, 29],
      ['sinnoh-route-207', 64, 116, 22, 7],
      ['sinnoh-route-208', 86, 115, 13, 8],
      ['sinnoh-route-209', 114, 109, 14, 14, [[6,0], [14,0], [14,14], [0,14], [0,6], [6,6]]],
      ['sinnoh-route-210', 120, 73, 8, 28],
      ['sinnoh-route-210', 108, 73, 12, 8],
      ['sinnoh-route-211', 78, 73, 22, 8],
      ['sinnoh-route-212', 100, 123, 8, 20],
      ['sinnoh-route-212', 100, 143, 27, 8],
      ['sinnoh-route-213', 141, 143, 22, 8],
      ['sinnoh-route-213', 155, 137, 8, 6],
      ['sinnoh-route-214', 155, 102, 8, 18],
      ['sinnoh-route-215', 128, 87, 20, 8],
      ['sinnoh-route-216', 64, 45, 29, 8],
      ['sinnoh-route-217', 64, 18, 8, 27],
      ['sinnoh-route-218', 16, 122, 13, 8],
      ['sinnoh-route-219', 36, 151, 8, 10],
      ['sinnoh-route-220', 36, 161, 8, 4],
      ['sinnoh-route-220', 44, 157, 10, 8],
      ['sinnoh-route-221', 54, 157, 10, 8],
      ['sinnoh-route-222', 163, 129, 20, 8],
      ['sinnoh-route-223', 183, 94, 8, 28],
      ['sinnoh-route-224', 191, 76, 10, 10],
      ['sinnoh-route-224', 197, 16, 8, 64],
      ['sinnoh-route-225', 134, 31, 7, 21],
      ['sinnoh-route-226', 149, 31, 20, 8],
      ['sinnoh-route-227', 162, 17, 8, 14],
      ['sinnoh-route-228', 169, 31, 8, 21],
      ['sinnoh-route-229', 169, 52, 15, 7],
      ['sinnoh-route-230', 149, 52, 20, 8],

      ['sinnoh-twinleaf-town', 22, 150, 8, 8],
      ['sinnoh-canalave-city', 8, 116, 8, 14],
      // One target per city. Polygon points are relative to the bounding box.
      ['sinnoh-oreburgh-city', 57, 123, 14, 13, [[0,0], [14,0], [14,13], [8,13], [8,6], [0,6]]],
      ['sinnoh-eterna-city', 65, 74, 13, 13, [[0,0], [13,0], [13,6], [6,6], [6,13], [0,13]]],
      ['sinnoh-snowpoint-city', 78, 4, 8, 14],
      ['sinnoh-celestic-town', 100, 73, 8, 8],
      ['sinnoh-veilstone-city', 148, 87, 15, 15],
      ['sinnoh-pastoria-city', 127, 136, 14, 15],
      ['sinnoh-sunyshore-city', 183, 122, 15, 15],
      ['sinnoh-pokemon-league', 183, 80, 8, 8],
      ['sinnoh-resort-area', 176, 59, 8, 8],

      ['sinnoh-lake-verity', 11, 140, 12, 12],
      ['sinnoh-lake-acuity', 64, 8, 12, 10],
      ['sinnoh-acuity-lakefront', 64, 3, 14, 5],
      ['sinnoh-lake-valor', 148, 123, 12, 12],
      ['sinnoh-valor-lakefront', 160, 120, 5, 17],
      ['sinnoh-mt-coronet', 85, 53, 8, 20],
      ['sinnoh-mt-coronet', 85, 81, 8, 21],
      ['sinnoh-mt-coronet', 78, 94, 7, 21],
      ['sinnoh-valley-windworks', 44, 101, 14, 8],
      ['sinnoh-sendoff-spring', 163, 108, 13, 15],
      ['sinnoh-victory-road', 183, 88, 8, 6],
      ['sinnoh-stark-mountain', 162, 10, 8, 7],
      ['sinnoh-flower-paradise', 194, 2, 14, 14],
      ['sinnoh-iron-island', 21, 65, 10, 11],
      ['sinnoh-newmoon-island', 28, 16, 11, 11],
    ],
  },
  unova: {
    image: './images/maps/unova-routes.svg',
    size: [256, 168],
    subtitle: 'Elegí un camino, un círculo azul o un punto verde. Black City y White Forest comparten el mismo marcador.',
    placesWithoutData: [
      ['Nimbasa City', 126, 85, 12, 12],
      ['Join Avenue', 128, 100, 8, 8],
      ['Mistralton City', 34, 61, 12, 12],
      ['Opelucid City', 126, 37, 12, 12],
      ['Lacunosa Town', 184, 37, 12, 12],
      ['Pokémon League', 164, 9, 12, 12],
      ['Black City', 184, 85, 6, 12],
      ['Floccesy Town', 26, 121, 13, 13],
      ['Lentimas Town', 181, 61, 12, 12],
      ['Anville Town', 3, 26, 8, 8],
      ['Pokéstar Studios', 60, 111, 8, 8],
      ['Cave of Being', 37, 134, 8, 8],
      ['Pokémon World Tournament', 73, 99, 8, 8],
      ['Entralink', 128, 63, 8, 8],
      ['Unity Tower', 95, 153, 8, 8],
      ['Poké Transfer Lab', 173, 80, 7, 8],
      ['Plasma Frigate', 218, 147, 8, 8],
      ['Tubeline Bridge', 94, 38, 19, 7],
      ['Skyarrow Bridge', 138, 115, 59, 18, [[0,12],[59,0],[59,6],[0,18]]],
      ['Marine Tube', 230, 35, 25, 37, [[10,0],[25,0],[25,37],[0,37],[0,31],[19,31],[19,6],[10,6]]],
    ],
    boxes: [
      ['unova-route-1', 228, 144, 8, 8],
      ['unova-route-2', 225, 124, 10, 10, [[0,0],[7,0],[10,10],[3,10]]],
      ['unova-route-3', 209, 115, 13, 6],
      ['unova-route-4', 129, 97, 6, 27],
      ['unova-route-5', 113, 88, 13, 6],
      ['unova-route-6', 42, 68, 30, 23, [[0,4],[3,0],[30,19],[27,23]]],
      ['unova-route-7', 42, 43, 30, 23, [[0,19],[27,0],[30,4],[3,23]]],
      ['unova-route-8', 80, 40, 14, 6],
      ['unova-route-9', 113, 40, 13, 6],
      ['unova-route-10', 129, 23, 36, 16, [[0,16],[5,5],[28,5],[32,0],[36,4],[30,11],[9,11],[6,16]]],
      ['unova-route-11', 138, 40, 13, 6],
      ['unova-route-12', 169, 40, 15, 6],
      ['unova-route-13', 192, 43, 30, 23, [[0,4],[3,0],[30,19],[27,23]]],
      ['unova-route-14', 192, 68, 30, 23, [[0,19],[27,0],[30,4],[3,23]]],
      ['unova-route-15', 169, 88, 15, 6],
      ['unova-route-16', 138, 88, 13, 6],
      ['unova-route-17', 213, 155, 13, 6],
      ['unova-route-18', 202, 155, 11, 6],
      ['unova-route-19', 11, 125, 17, 22, [[0,5],[17,0],[17,6],[6,10],[6,22],[0,22]]],
      ['unova-route-20', 39, 124, 24, 7],
      ['unova-route-21', 225, 42, 13, 24, [[7,0],[13,0],[13,16],[4,24],[0,20],[7,13]]],
      ['unova-route-22', 211, 33, 18, 6],
      ['unova-route-23', 188, 13, 17, 26, [[0,0],[11,0],[11,20],[17,20],[17,26],[5,26],[5,6],[0,6]]],

      // Bridges and underground passages.
      ['unova-driftveil-drawbridge', 80, 86, 33, 8],
      ['unova-village-bridge', 151, 38, 18, 8],
      ['unova-marvelous-bridge', 151, 86, 18, 8],
      ['unova-desert-resort', 118, 101, 11, 6],
      ['unova-clay-tunnel', 69, 58, 6, 27],
      ['unova-relic-passage', 78, 102, 54, 30, [[0,5],[2,0],[54,25],[52,30]]],
      ['unova-relic-passage', 101, 114, 8, 8],
      ['unova-reversal-mountain', 193, 64, 25, 6],

      // Cities and towns.
      ['unova-nuvema-town', 226, 152, 12, 12],
      ['unova-accumula-town', 226, 132, 12, 12],
      ['unova-striaton-city', 222, 112, 12, 12],
      ['unova-nacrene-city', 197, 112, 12, 12],
      ['unova-castelia-city', 126, 124, 12, 12],
      ['unova-driftveil-city', 68, 85, 12, 12],
      ['unova-icirrus-city', 68, 37, 12, 12],
      ['unova-undella-town', 218, 61, 12, 12],
      ['unova-white-forest', 190, 85, 6, 12],
      ['unova-aspertia-city', 8, 147, 12, 12],
      ['unova-virbank-city', 63, 121, 12, 13],
      ['unova-humilau-city', 229, 30, 12, 12],

      // Landmarks above the routes. Victory Road has two entrances.
      ['unova-victory-road', 159, 20, 8, 8],
      ['unova-victory-road', 180, 12, 8, 8],
      ['unova-ns-castle', 178, 2, 8, 8],
      ['unova-giant-chasm', 204, 32, 7, 8],
      ['unova-seaside-cave', 231, 49, 8, 8],
      ['unova-undella-bay', 238, 59, 8, 8],
      ['unova-strange-house', 194, 55, 8, 8],
      ['unova-abundant-shrine', 193, 73, 8, 8],
      ['unova-dreamyard', 235, 114, 8, 8],
      ['unova-wellspring-cave', 211, 106, 8, 8],
      ['unova-pinwheel-forest', 190, 121, 8, 8],
      ['unova-p2-laboratory', 210, 147, 8, 8],
      ['unova-castelia-sewers', 153, 139, 7, 8],
      ['unova-relic-castle', 111, 100, 7, 8],
      ['unova-lostlorn-forest', 142, 80, 8, 8],
      ['unova-liberty-island', 70, 141, 8, 8],
      ['unova-virbank-complex', 60, 134, 8, 8],
      ['unova-floccesy-ranch', 37, 114, 8, 8],
      ['unova-mistralton-cave', 60, 67, 8, 8],
      ['unova-underground-ruins', 68, 73, 8, 8],
      ['unova-chargestone-cave', 38, 76, 8, 8],
      ['unova-celestial-tower', 50, 46, 8, 8],
      ['unova-twist-mountain', 68, 51, 8, 8],
      ['unova-dragonspiral-tower', 62, 27, 8, 8],
      ['unova-moor-of-icirrus', 84, 32, 8, 8],
      ['unova-challengers-cave', 113, 45, 8, 8],
    ],
  },
  kalos: {
    image: './images/maps/kalos-routes.png',
    size: [2000, 1312],
    subtitle: 'Elegí un camino blanco, una localidad azul o un punto de interés naranja. También podés buscar en la lista.',
    placesWithoutData: [
      mapSegment('Route 1', 1324, 1028, 1324, 1072),
      mapCircle('Poké Ball Factory', 1031, 76, 36),
      mapCircle('Kalos Power Plant', 766, 532, 54),
      mapCircle('Dendemille Town', 1369, 393, 57),
      mapCircle('Anistar City', 1756, 498, 57),
      mapCircle('Chamber of Emptiness', 1387, 788, 51),
      mapCircle('Pokémon League', 1469, 575, 57),
      mapCircle('Kiloude City', 1498, 1212, 58),
    ],
    boxes: [
      mapSegment('kalos-route-2', 1324, 844, 1324, 975),
      mapSegment('kalos-route-3', 1229, 744, 1324, 844),
      mapSegment('kalos-route-4', 1035, 487, 1229, 744),
      mapSegment('kalos-route-5', 1035, 487, 819, 756),
      mapSegment('kalos-route-6', 589, 584, 819, 756),
      mapSegment('kalos-route-7', 442, 752, 819, 756),
      mapSegment('kalos-route-8', 350, 749, 449, 994),
      mapSegment('kalos-route-9', 449, 994, 723, 990),
      mapSegment('kalos-route-10', 180, 624, 350, 749),
      mapSegment('kalos-route-11', 180, 624, 247, 521),
      mapSegment('kalos-route-12', 300, 472, 687, 392),
      mapSegment('kalos-route-13', 687, 392, 1035, 487),
      mapSegment('kalos-route-14', 1031, 149, 1035, 487),
      mapSegment('kalos-route-15', 1031, 149, 1369, 393),
      mapSegment('kalos-route-16', 1035, 487, 1369, 393),
      mapSegment('kalos-route-17', 1369, 393, 1756, 498),
      mapSegment('kalos-route-18', 1756, 498, 1863, 600),
      mapSegment('kalos-route-19', 1863, 600, 1694, 729),
      mapSegment('kalos-route-20', 1694, 729, 1614, 989),
      mapSegment('kalos-route-21', 1469, 720, 1694, 729),
      mapSegment('kalos-route-22', 1229, 744, 1469, 720),
      mapSegment('kalos-azure-bay', 501, 239, 687, 392),
      mapSegment('kalos-victory-road', 1469, 575, 1469, 720),

      mapCircle('kalos-vaniville-town', 1324, 1125, 58),
      mapCircle('kalos-aquacorde-town', 1324, 975, 57),
      mapCircle('kalos-santalune-city', 1229, 744, 57),
      mapCircle('kalos-lumiose-city', 1035, 487, 114),
      mapCircle('kalos-camphrier-town', 819, 756, 57),
      mapCircle('kalos-ambrette-town', 449, 994, 58),
      mapCircle('kalos-cyllage-city', 350, 749, 57),
      mapCircle('kalos-geosenge-town', 180, 624, 57),
      mapCircle('kalos-shalour-city', 300, 472, 56),
      mapCircle('kalos-coumarine-city', 687, 392, 58),
      mapCircle('kalos-laverre-city', 1031, 149, 55),
      mapCircle('kalos-couriway-town', 1863, 600, 57),
      mapCircle('kalos-snowbelle-city', 1694, 729, 56),

      mapCircle('kalos-santalune-forest', 1324, 844, 52),
      mapCircle('kalos-parfum-palace', 589, 584, 52),
      mapCircle('kalos-connecting-cave', 442, 752, 47),
      mapCircle('kalos-glittering-cave', 723, 990, 53),
      mapCircle('kalos-reflection-cave', 247, 521, 47),
      mapCircle('kalos-sea-spirits-den', 501, 239, 53),
      mapCircle('kalos-lost-hotel', 1190, 339, 54),
      mapCircle('kalos-frost-cavern', 1449, 301, 53),
      mapCircle('kalos-terminus-cave', 1922, 493, 53),
      mapCircle('kalos-pokemon-village', 1614, 989, 53),
    ],
  },
  alola: {
    image: './images/maps/alola-routes.png',
    size: [2000, 998],
    subtitle: 'Elegí un camino rojo, un rombo o un cuadrado violeta. Buscá las demás zonas en la lista.',
    placesWithoutData: [
      mapCircle('Po Town', 1498, 441, 29),
      mapCircle('Battle Tree', 327, 303, 23),
    ],
    boxes: [
      // Melemele
      mapPath('alola-route-1', [[651,173],[653,213],[778,213],[781,239],[707,288],[634,248],[579,248]]),
      mapPath('alola-route-1', [[780,238],[800,267],[770,295]], 26),
      mapPath('alola-route-2', [[579,250],[538,247],[537,121],[553,113],[598,103]]),
      mapPath('alola-route-3', [[598,103],[668,85],[701,110],[701,198]]),
      mapCircle('alola-hauoli-city', 579, 251, 30),
      mapCircle('alola-iki-town', 651, 173, 26),
      mapCircle('alola-verdant-cavern', 557, 150, 19),
      mapCircle('alola-melemele-meadow', 684, 144, 17),
      mapCircle('alola-ten-carat-hill', 746, 299, 21),
      mapCircle('alola-kalae-bay', 754, 137, 32),
      mapCircle('alola-melemele-sea', 846, 317, 45),

      // Akala
      mapPath('alola-route-4', [[1062,338],[1123,338],[1154,321],[1154,257]], 34),
      mapPath('alola-paniola-ranch', [[1154,257],[1154,215],[1191,215],[1191,279]], 32),
      mapPath('alola-route-5', [[1140,102],[1191,187],[1191,215]]),
      mapSegment('alola-route-5', 1119, 175, 1184, 175, 28),
      mapPath('alola-route-6', [[1191,279],[1191,350],[1220,352]], 34),
      mapPath('alola-route-7', [[1191,279],[1263,279],[1285,263],[1285,70]]),
      mapPath('alola-route-8', [[1140,102],[1172,56],[1207,45],[1256,49],[1285,70]]),
      mapPath('alola-route-9', [[1031,417],[1045,447],[1076,471],[1120,483],[1162,484]]),
      mapSegment('alola-digletts-tunnel', 1132, 354, 1068, 448, 32),
      mapPath('alola-hano-beach', [[1220,352],[1250,368],[1287,369],[1320,351]], 32),
      mapCircle('alola-heahea-city', 1062, 334, 29),
      mapCircle('alola-paniola-town', 1156, 257, 24),
      mapCircle('alola-konikoni-city', 1031, 417, 28),
      mapCircle('alola-brooklet-hill', 1119, 175, 22),
      mapCircle('alola-lush-jungle', 1172, 82, 17),
      mapCircle('alola-wela-volcano-park', 1244, 122, 23),
      mapCircle('alola-royal-avenue', 1239, 228, 29),
      mapCircle('alola-hano-beach', 1265, 344, 24),
      mapCircle('alola-memorial-hill', 1135, 464, 19),

      // Ula’ula
      mapPath('alola-route-10', [[1630,644],[1764,644],[1764,598]]),
      mapPath('alola-route-11', [[1764,625],[1780,651],[1825,652]], 34),
      mapPath('alola-route-12', [[1825,652],[1856,669],[1880,692],[1903,739],[1910,778],[1903,804],[1882,822],[1830,824]]),
      mapSegment('alola-route-13', 1830, 824, 1588, 835, 38),
      mapPath('alola-route-14', [[1588,835],[1582,899],[1598,927],[1640,928]]),
      mapPath('alola-route-15', [[1588,835],[1510,835],[1483,815],[1483,722]]),
      mapSegment('alola-route-16', 1483, 722, 1516, 610, 38),
      mapPath('alola-route-17', [[1516,610],[1553,489],[1544,470],[1498,441]]),
      mapSegment('alola-mount-lanakila', 1589, 834, 1614, 691, 38),
      mapSegment('alola-haina-desert', 1722, 811, 1712, 734, 38),
      mapCircle('alola-haina-desert', 1712, 734, 21),
      mapCircle('alola-mount-lanakila', 1614, 691, 22),
      mapCircle('alola-malie-city', 1764, 598, 29),
      mapCircle('alola-tapu-village', 1588, 835, 27),
      mapCircle('alola-mount-hokulani', 1642, 548, 25),
      mapCircle('alola-ulaula-meadow', 1547, 613, 22),
      mapCircle('alola-blush-mountain', 1804, 748, 24),
      mapCircle('alola-thrifty-megamart', 1640, 928, 23),

      // Poni and Aether Paradise
      mapPath('alola-poni-wilds', [[162,507],[162,450],[175,431],[248,431]]),
      mapSegment('alola-ancient-poni-path', 249, 431, 249, 474, 34),
      mapPath('alola-poni-breaker-coast', [[249,474],[249,499],[263,507],[317,507]], 30),
      mapPath('alola-vast-poni-canyon', [[248,431],[272,424],[272,378],[252,334]]),
      mapSegment('alola-poni-grove', 264, 467, 316, 466, 32),
      mapPath('alola-poni-plains', [[316,466],[345,460],[362,440],[362,395]]),
      mapPath('alola-poni-coast', [[362,395],[362,371],[344,338]]),
      mapSegment('alola-poni-gauntlet', 344, 338, 327, 303, 34),
      mapCircle('alola-vast-poni-canyon', 252, 334, 20),
      mapCircle('alola-seafolk-village', 162, 507, 28),
      mapCircle('alola-exeggutor-island', 45, 488, 27),
      mapCircle('alola-ruins-of-hope', 317, 502, 20),
      ['alola-aether-paradise', 745, 563, 178, 96, [[0,82],[49,0],[133,0],[178,82],[165,96],[14,96]]],
    ],
  },
  galar: {
    image: './images/maps/galar-hd.webp',
    size: [728, 1420],
    subtitle: 'Elegí una ruta, una ciudad o una zona. La Isla de la Armadura está a la derecha y las Nieves de la Corona, al sur.',
    placesWithoutData: [
      mapCircle('Postwick', 200, 975, 17),
      mapCircle('Wedgehurst', 199, 907, 16),
      mapCircle('Turffield', 90, 580, 17),
      mapCircle('Hammerlocke', 191, 492, 22),
      mapCircle('Stow-on-Side', 92, 450, 16),
      mapCircle('Ballonlea', 74, 347, 17),
      mapCircle('Circhester', 315, 378, 18),
      mapCircle('Spikemuth', 344, 496, 17),
      mapCircle('Wyndon', 191, 135, 23),
      mapCircle('Freezington', 115, 1197, 18),
      mapCircle('Crown Shrine', 201, 1054, 14),
    ],
    boxes: [
      // Mainland routes and towns
      mapSegment('galar-route-1', 200, 975, 200, 907, 24),
      mapPath('galar-route-2', [[199,907],[199,890],[270,890],[271,861],[239,861]], 22),
      mapSegment('galar-route-3', 66, 657, 186, 657, 24),
      mapPath('galar-route-4', [[66,630],[67,603],[90,580]], 22),
      mapSegment('galar-route-5', 90, 580, 279, 580, 24),
      mapPath('galar-route-6', [[92,451],[111,452],[112,496],[191,496]], 22),
      mapSegment('galar-route-7', 191, 496, 319, 496, 23),
      mapPath('galar-route-8', [[257,496],[257,462],[281,423],[281,379],[315,379]], 22),
      mapPath('galar-route-9', [[315,379],[348,379],[348,425],[319,467],[319,496],[344,496]], 22),
      mapPath('galar-route-10', [[180,329],[217,329],[217,298],[191,298],[191,225]], 22),
      mapPath('galar-slumbering-weald', [[200,975],[190,984],[135,984],[115,961]], 23),
      mapSegment('galar-galar-mine', 66, 646, 66, 616, 25),
      mapSegment('galar-motostoke-outskirts', 226, 657, 269, 657, 22),
      mapPath('galar-galar-mine-no-2', [[269,657],[285,636],[279,580]], 23),
      mapPath('galar-glimwood-tangle', [[92,451],[92,369],[74,347]], 23),
      ['galar-motostoke', 127, 628, 99, 78],
      mapCircle('galar-hulbury', 279, 580, 19),

      // Wild Area, from Hammerlocke to the station
      ['galar-hammerlocke-hills', 166, 508, 69, 22],
      ['galar-lake-of-outrage', 145, 515, 21, 30],
      ['galar-giants-cap', 166, 530, 10, 38],
      ['galar-dusty-bowl', 176, 530, 34, 38],
      ['galar-giants-mirror', 210, 530, 12, 38],
      ['galar-stony-wilderness', 168, 592, 53, 12],
      ['galar-bridge-field', 210, 604, 30, 41, [[0,0],[12,0],[30,24],[30,41],[18,41],[18,29],[0,11]]],
      ['galar-motostoke-riverbank', 226, 669, 22, 36],
      ['galar-watchtower-ruins', 117, 707, 35, 25],
      ['galar-dappled-grove', 117, 788, 26, 30],
      ['galar-west-lake-axewell', 117, 732, 35, 56],
      ['galar-east-lake-axewell', 152, 707, 48, 81],
      mapCircle('galar-axews-eye', 169, 759, 11),
      ['galar-north-lake-miloch', 200, 706, 48, 47],
      ['galar-south-lake-miloch', 200, 753, 29, 63],
      ['galar-giants-seat', 229, 753, 19, 63],
      ['galar-rolling-fields', 143, 788, 57, 41],

      // Isle of Armor
      mapCircle('galar-insular-sea', 455, 441, 23),
      mapCircle('galar-honeycalm-sea', 510, 430, 32),
      mapCircle('galar-honeycalm-island', 503, 434, 16),
      mapCircle('galar-stepping-stone-sea', 449, 515, 33),
      mapCircle('galar-workout-sea', 547, 596, 35),
      ['galar-potbottom-desert', 541, 424, 64, 21],
      ['galar-warm-up-tunnel', 543, 445, 42, 13],
      ['galar-training-lowlands', 536, 458, 49, 24],
      ['galar-challenge-road', 585, 445, 20, 44],
      ['galar-brawlers-cave', 573, 489, 36, 24],
      ['galar-forest-of-focus', 528, 482, 45, 32],
      mapCircle('galar-challenge-beach', 504, 504, 23),
      ['galar-soothing-wetlands', 534, 514, 38, 23],
      ['galar-fields-of-honor', 535, 537, 50, 33],
      mapCircle('galar-courageous-cavern', 528, 535, 12),
      mapCircle('galar-loop-lagoon', 498, 554, 22),

      // Crown Tundra
      ['galar-slippery-slope', 88, 1151, 61, 33],
      ['galar-frostpoint-field', 88, 1206, 52, 17],
      ['galar-giants-bed', 87, 1223, 189, 72, [[0,0],[162,0],[162,30],[189,30],[189,72],[121,72],[121,56],[34,56],[34,30],[0,30]]],
      ['galar-old-cemetery', 159, 1253, 48, 26],
      ['galar-snowslide-slope', 169, 1126, 80, 96, [[0,4],[55,0],[55,41],[80,55],[80,96],[59,96],[59,78],[0,48]]],
      ['galar-tunnel-to-the-top', 195, 1090, 59, 36],
      mapPath('galar-path-to-the-peak', [[201,1054],[201,1081],[234,1081]], 17),
      ['galar-giants-foot', 249, 1224, 31, 29],
      ['galar-roaring-sea-caves', 252, 1156, 39, 67],
      mapCircle('galar-frigid-sea', 354, 1185, 43),
      ['galar-three-point-pass', 295, 1200, 42, 28],
      ['galar-ballimere-lake', 157, 1300, 109, 85],
      mapCircle('galar-lakeside-cave', 258, 1311, 13),
    ],
  },
  hisui: {
    image: './images/maps/hisui-routes.png',
    size: [1280, 720],
    subtitle: 'Elegí un punto para ver sus Pokémon. Las posiciones son aproximadas. Las distorsiones pueden aparecer en distintas zonas.',
    showDots: true,
    showUnpositioned: true,
    placesWithoutData: [
      mapCircle('Pearl Settlement', 557, 121, 22),
      mapCircle('Diamond Settlement', 823, 392, 22),
    ],
    boxes: [
      mapCircle('hisui-jubilife-village', 395, 399, 42),

      // Obsidian Fieldlands
      mapCircle('hisui-floaro-gardens', 227, 425, 23),
      mapCircle('hisui-aspiration-hill', 291, 438, 23),
      mapCircle('hisui-horseshoe-plains', 457, 440, 23),
      mapCircle('hisui-grueling-grove', 536, 466, 23),
      mapCircle('hisui-worn-bridge', 348, 452, 22),
      mapCircle('hisui-windswept-run', 270, 481, 23),
      mapCircle('hisui-lake-verity', 352, 511, 26),
      mapCircle('hisui-sandgem-flats', 226, 518, 24),
      mapCircle('hisui-deertrack-path', 412, 478, 22),
      mapCircle('hisui-deertrack-heights', 493, 487, 22),
      mapCircle('hisui-obsidian-falls', 585, 498, 22),
      mapCircle('hisui-oreburrow-tunnel', 632, 529, 22),
      mapCircle('hisui-natures-pantry', 524, 541, 22),
      mapCircle('hisui-tidewater-dam', 486, 584, 22),
      mapCircle('hisui-ramanas-island', 452, 549, 23),
      mapCircle('hisui-the-heartwood', 561, 594, 24),
      mapCircle('hisui-grandtree-arena', 620, 626, 24),

      // Crimson Mirelands
      mapCircle('hisui-cloudpool-ridge', 787, 350, 22),
      mapCircle('hisui-shrouded-ruins', 849, 350, 22),
      mapCircle('hisui-lake-valor', 910, 393, 26),
      mapCircle('hisui-diamond-heath', 864, 419, 22),
      mapCircle('hisui-golden-lowlands', 777, 418, 22),
      mapCircle('hisui-bolderoll-slope', 806, 458, 22),
      mapCircle('hisui-scarlet-bog', 891, 458, 22),
      mapCircle('hisui-cottonsedge-prairie', 973, 421, 22),
      mapCircle('hisui-droning-meadow', 958, 472, 22),
      mapCircle('hisui-gapejaw-bog', 757, 498, 22),
      mapCircle('hisui-sludge-mound', 852, 503, 22),
      mapCircle('hisui-ursas-ring', 886, 546, 22),
      mapCircle('hisui-holm-of-trials', 792, 573, 25),

      // Cobalt Coastlands
      mapCircle('hisui-firespit-island', 1068, 201, 30),
      mapCircle('hisui-islespy-shore', 1052, 266, 23),
      mapCircle('hisui-turnback-cave', 981, 261, 21),
      mapCircle('hisui-spring-path', 949, 293, 21),
      mapCircle('hisui-seaside-hollow', 1021, 307, 21),
      mapCircle('hisui-veilstone-cape', 1092, 260, 20),
      mapCircle('hisui-seagrass-haven', 1159, 280, 21),
      mapCircle('hisui-windbreak-stand', 985, 328, 21),
      mapCircle('hisui-crossing-slope', 930, 337, 21),
      mapCircle('hisui-ginkgo-landing', 1033, 356, 21),
      mapCircle('hisui-castaway-shore', 1076, 364, 21),
      mapCircle('hisui-tranquility-cove', 1107, 316, 23),
      mapCircle('hisui-lunkers-lair', 1064, 302, 20),
      mapCircle('hisui-aipom-hill', 993, 376, 21),
      mapCircle('hisui-hideaway-bay', 1032, 433, 21),
      mapCircle('hisui-bathers-lagoon', 1067, 409, 21),
      mapCircle('hisui-deadwood-haunt', 1112, 393, 21),
      mapCircle('hisui-coastlands-camp', 1157, 378, 21),
      mapCircle('hisui-sands-reach', 1187, 329, 22),
      mapCircle('hisui-tombolo-walk', 1150, 424, 21),

      // Coronet Highlands
      mapCircle('hisui-temple-of-sinnoh', 625, 262, 25),
      mapCircle('hisui-cloudcap-pass', 641, 314, 21),
      mapCircle('hisui-sacred-plaza', 592, 301, 21),
      mapCircle('hisui-celestica-ruins', 544, 272, 21),
      mapCircle('hisui-celestica-trail', 539, 323, 21),
      mapCircle('hisui-moonview-arena', 489, 288, 21),
      mapCircle('hisui-primeval-grotto', 580, 352, 21),
      mapCircle('hisui-stonetooth-rows', 505, 365, 21),
      mapCircle('hisui-bolderoll-ravine', 557, 400, 21),
      mapCircle('hisui-fabled-spring', 617, 432, 21),
      mapCircle('hisui-heavenward-lookout', 680, 451, 21),
      mapCircle('hisui-wayward-wood', 728, 420, 21),
      mapCircle('hisui-wayward-cave', 678, 397, 21),
      mapCircle('hisui-ancient-quarry', 631, 371, 21),
      mapCircle('hisui-sonorous-path', 731, 364, 21),
      mapCircle('hisui-clamberclaw-cliffs', 696, 293, 21),
      mapCircle('hisui-lonely-spring', 763, 298, 21),

      // Alabaster Icelands
      mapCircle('hisui-lake-acuity', 468, 58, 26),
      mapCircle('hisui-snowpoint-temple', 524, 75, 22),
      mapCircle('hisui-glacier-terrace', 471, 117, 22),
      mapCircle('hisui-avaluggs-legacy', 514, 162, 22),
      mapCircle('hisui-ice-column-chamber', 561, 178, 22),
      mapCircle('hisui-hearts-crag', 652, 169, 22),
      mapCircle('hisui-arenas-approach', 421, 107, 22),
      mapCircle('hisui-avalanche-slopes', 435, 162, 22),
      mapCircle('hisui-icebound-falls', 459, 211, 22),
      mapCircle('hisui-snowfall-hot-spring', 421, 254, 22),
      mapCircle('hisui-bonechill-wastes', 523, 222, 22),
      mapCircle('hisui-whiteout-valley', 590, 216, 22),
    ],
  },
  paldea: {
    image: './images/maps/paldea-routes.png',
    size: [1024, 1024],
    showDots: true,
    subtitle: 'Elegí un punto para explorar las provincias, las ciudades y los mares de Paldea.',
    placesWithoutData: [
      mapCircle('Los Platos', 490, 893, 20),
      mapCircle('Mesagoza', 490, 782, 49),
      mapCircle('Cortondo', 292, 783, 29),
      mapCircle('Alfornada', 175, 907, 32),
      mapCircle('Porto Marinada', 100, 499, 29),
      mapCircle('Cascarrafa', 305, 538, 30),
      mapCircle('Medali', 407, 470, 29),
      mapCircle('Montenevera', 561, 297, 29),
      mapCircle('Zapapico', 649, 555, 28),
      mapCircle('Levincia', 843, 590, 43),
      mapCircle('Artazon', 766, 756, 32),
    ],
    boxes: [
      // South Province and the central crater
      mapCircle('paldea-cabo-poco', 492, 971, 22),
      mapCircle('paldea-poco-path', 518, 933, 20),
      mapCircle('paldea-south-province-area-one', 444, 870, 28),
      mapCircle('paldea-south-province-area-two', 361, 769, 38),
      mapCircle('paldea-south-province-area-three', 625, 781, 46),
      mapCircle('paldea-south-province-area-four', 342, 909, 40),
      mapCircle('paldea-south-province-area-five', 613, 902, 43),
      mapCircle('paldea-south-province-area-six', 197, 862, 26),
      mapCircle('paldea-the-pokemon-league', 396, 688, 27),
      mapCircle('paldea-the-great-crater-of-paldea', 492, 620, 94),

      // West Province
      mapCircle('paldea-west-province-area-one', 189, 655, 51),
      mapCircle('paldea-west-province-area-two', 211, 449, 35),
      mapCircle('paldea-west-province-area-three', 412, 414, 30),
      mapCircle('paldea-asado-desert', 189, 543, 54),
      mapCircle('paldea-casseroya-lake', 239, 324, 63),
      mapCircle('paldea-socarrat-trail', 238, 200, 42),

      // North and East Provinces
      mapCircle('paldea-north-province-area-one', 784, 309, 42),
      mapCircle('paldea-north-province-area-two', 840, 392, 43),
      mapCircle('paldea-north-province-area-three', 459, 154, 34),
      mapCircle('paldea-glaseado-mountain', 552, 225, 46),
      mapCircle('paldea-tagtree-thicket', 661, 464, 39),
      mapCircle('paldea-east-province-area-one', 838, 727, 47),
      mapCircle('paldea-east-province-area-two', 742, 631, 42),
      mapCircle('paldea-east-province-area-three', 774, 514, 49),

      mapCircle('paldea-north-paldean-sea', 514, 65, 46),
      mapCircle('paldea-east-paldean-sea', 947, 581, 48),
      mapCircle('paldea-south-paldean-sea', 732, 952, 43),
      mapCircle('paldea-west-paldean-sea', 53, 386, 43),
    ],
  }
};

async function fetchJson(url) {
  // Revalidate local JSON after a data refresh, including previous empty results.
  const res = await fetch(url, { cache: 'no-cache' });
  const contentType = res.headers.get('content-type') || '';
  let data = {};
  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => ({}));
  } else {
    const text = await res.text().catch(() => '');
    try { data = JSON.parse(text); } catch { data = { error: text.slice(0, 120) }; }
  }
  if (!res.ok) throw new Error(data.error || `No se pudo cargar ${url} (${res.status})`);
  return data;
}

function getRegion() {
  return state.regions.find((r) => r.key === state.regionKey) || null;
}

function renderRegionSelect() {
  els.regionSelect.innerHTML = '<option value="">Elegí una región</option>' + state.regions.map((r) =>
    `<option value="${escapeHtml(r.key)}">${escapeHtml(r.name)}</option>`
  ).join('');
  els.regionOptions.innerHTML = state.regions.map((r) => `
    <button type="button" data-region="${escapeHtml(r.key)}">
      ${escapeHtml(r.name)}
    </button>`).join('');
}

function renderLocationList() {
  const region = getRegion();
  if (!region) {
    els.locationList.innerHTML = '<div class="empty-state small">Seleccioná una región.</div>';
    els.locationCount.textContent = '';
    return;
  }
  const q = els.locationSearch.value.trim().toLowerCase();
  const filtered = region.locations.filter((loc) => loc.name.toLowerCase().includes(q));
  els.locationCount.textContent = `${filtered.length}/${region.locations.length}`;

  if (!filtered.length) {
    els.locationList.innerHTML = '<div class="empty-state small">No hay ubicaciones que coincidan con la búsqueda.</div>';
    return;
  }

  els.locationList.innerHTML = filtered.map((loc) => {
    const active = loc.slug === state.selectedSlug ? 'active' : '';
    const type = locationType(loc.name);
    const tag = type === 'route' ? 'Ruta' : type === 'city' ? 'Ciudad' : 'Zona';
    return `
      <button class="location-item ${active}" data-slug="${escapeHtml(loc.slug)}" title="${escapeHtml(loc.name)}">
        <span class="loc-name">${escapeHtml(loc.name)}</span>
        <span class="loc-tag">${tag}</span>
      </button>
    `;
  }).join('');
}

function renderMap() {
  const region = getRegion();
  els.mapTooltip.hidden = true;
  if (!region) {
    els.mapCanvas.innerHTML = `
      <div class="map-placeholder">
        <div class="map-placeholder-inner">
          <div class="compass" aria-hidden="true"><span>N</span></div>
          <p>Elegí una región para cargar su mapa</p>
        </div>
      </div>`;
    els.mapTitle.textContent = 'Mapa de la región';
    els.mapSubtitle.textContent = 'Hacé click en una zona del mapa o elegila desde la lista.';
    return;
  }

  const config = REGION_MAPS[region.key] || {};
  const image = config.image;
  const aspect = config.aspect || '4 / 3';
  const coords = config.coords || {};

  els.mapTitle.textContent = `Mapa de ${region.name}`;
  els.mapSubtitle.textContent = config.subtitle ?? (config.boxes
    ? `Elegí un camino, una ciudad (rojo) o un lugar de interés (${config.landmarkColor || 'azul'}). Pasá el mouse para ver los Pokémon.`
    : 'Hacé click en una ruta o zona. Pasá el mouse para ver una vista rápida de los Pokémon.');

  const markers = region.locations.map((loc) => {
    const pos = coords[loc.slug];
    const type = locationType(loc.name);
    const active = loc.slug === state.selectedSlug ? 'active' : '';
    return { ...loc, pos, type, active };
  });

  // Draw in map order so landmarks sit above roads and cities.
  if (config.boxes) {
    const [width, height] = config.size;
    const mapped = new Set(config.boxes.map(([slug]) => slug));
    const bySlug = new Map(markers.map((m) => [m.slug, m]));
    const boxed = config.boxes
      .filter(([slug]) => bySlug.has(slug))
      .map(([slug, ...rect]) => [bySlug.get(slug), ...rect]);
    for (const [name, ...rect] of config.placesWithoutData || []) {
      boxed.push([{ name, type: 'city', active: '' }, ...rect]);
    }
    els.mapCanvas.className = 'map-canvas has-image';
    els.mapCanvas.classList.toggle('show-dots', !!config.showDots);
    els.mapCanvas.style.aspectRatio = `${width} / ${height}`;
    els.mapCanvas.innerHTML = `
      ${image ? `<img class="map-image" src="${escapeHtml(image)}" alt="Mapa de ${escapeHtml(region.name)}" loading="lazy" onerror="this.style.opacity='0';" />` : ''}
      <div class="map-overlay">
        ${boxed.map(([m, x, y, w, h, shape]) => {
          const points = Array.isArray(shape) ? shape : null;
          const clip = points ? points.map(([px, py]) => `${100 * px / w}% ${100 * py / h}%`).join(', ') : '';
          return `
          <button
            class="map-hotspot ${m.type} ${m.active} ${shape === 'circle' ? 'round' : ''}"
            ${m.slug ? `data-slug="${escapeHtml(m.slug)}"` : 'data-empty-town'}
            data-name="${escapeHtml(m.name)}"
            style="left:${100 * x / width}%;top:${100 * y / height}%;width:${100 * w / width}%;height:${100 * h / height}%;${clip ? `clip-path:polygon(${clip})` : ''}"
            aria-label="${escapeHtml(m.name)}${m.slug ? '' : ' · Sin Pokémon'}"
          >
            ${points ? `<svg aria-hidden="true" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
              <polygon fill="none" points="${points.join(' ')}" vector-effect="non-scaling-stroke"/>
            </svg>` : ''}
          </button>
          `;
        }).join('')}
        ${config.showUnpositioned ? unpositionedListHtml(markers.filter(m => !mapped.has(m.slug))) : ''}
      </div>
    `;
    return;
  }

  const positioned = markers.filter((m) => m.pos);
  const unpositioned = markers.filter((m) => !m.pos);

  // If we have few/no coordinates, or only a generic placeholder map, show a visual grid fallback.
  const useGridFallback = config.generic || positioned.length < 8;

  if (useGridFallback) {
    els.mapCanvas.className = 'map-canvas';
    els.mapCanvas.innerHTML = `
      <div class="map-grid-fallback" aria-label="Mapa de ${escapeHtml(region.name)}">
        ${markers.map((m) => `
          <button
            class="map-marker ${m.type} ${m.active}"
            data-slug="${escapeHtml(m.slug)}"
            data-name="${escapeHtml(m.name)}"
            style=""
          >${escapeHtml(m.name)}</button>
        `).join('')}
      </div>
    `;
    return;
  }

  // Image map with positioned markers + a compact list below for missing ones
  els.mapCanvas.className = 'map-canvas has-image';
  els.mapCanvas.style.aspectRatio = aspect;
  els.mapCanvas.innerHTML = `
    ${image ? `<img class="map-image" src="${escapeHtml(image)}" alt="Mapa de ${escapeHtml(region.name)}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.background='linear-gradient(180deg,#deecd8 0%,#cfe2c8 100%)';" />` : ''}
    <div class="map-overlay">
      ${positioned.map((m) => `
        <button
          class="map-marker ${m.type} ${m.active}"
          data-slug="${escapeHtml(m.slug)}"
          data-name="${escapeHtml(m.name)}"
          style="left:${m.pos[0]}%;top:${m.pos[1]}%;"
          title="${escapeHtml(m.name)}"
        >${escapeHtml(shortLabel(m.name))}</button>
      `).join('')}
      ${unpositionedListHtml(unpositioned)}
    </div>
  `;
}

function unpositionedListHtml(items) {
  if (!items.length) return '';
  return `
    <div class="map-unpositioned">
      ${items.slice(0, 24).map((m) => `
        <button class="map-marker ${m.type} ${m.active}" data-slug="${escapeHtml(m.slug)}" data-name="${escapeHtml(m.name)}"
          style="position:static; transform:none; pointer-events:auto; font-size:10px; padding:4px 7px;">${escapeHtml(m.name)}</button>
      `).join('')}
      ${items.length > 24 ? `<span class="map-marker landmark" style="position:static;transform:none;pointer-events:auto;">+${items.length - 24} más en la lista</span>` : ''}
    </div>
  `;
}

function shortLabel(name) {
  return name
    .replace(/^Route\s+/i, 'R. ')
    .replace(/^Mt\.\s+/i, 'Mt. ')
    .replace(/^Pokemon\s+/i, 'Poké ')
    .replace(/\s+City$/i, '')
    .replace(/\s+Town$/i, '');
}

function renderGenSelect() {
  const data = state.locationData;
  if (!data || !data.sections || !data.sections.length) {
    els.genSelect.innerHTML = '<option value="">—</option>';
    els.genSelect.disabled = true;
    return;
  }
  const gens = data.sections.map((s) => s.generation).sort((a, b) => b - a);
  if (!state.selectedGeneration || !gens.includes(state.selectedGeneration)) {
    state.selectedGeneration = gens[0];
  }
  els.genSelect.disabled = false;
  els.genSelect.innerHTML = gens.map((g) =>
    `<option value="${g}" ${g === state.selectedGeneration ? 'selected' : ''}>Generación ${g}</option>`
  ).join('');
}

function getSelectedSection() {
  const data = state.locationData;
  if (!data) return null;
  return data.sections.find((s) => s.generation === state.selectedGeneration) || data.sections[0] || null;
}

function summarizeEncounters(section) {
  if (!section) return { methods: 0, pokemon: 0 };
  const names = new Set();
  for (const m of section.methods) {
    for (const e of m.encounters) names.add(e.pokemonSlug || e.pokemonName);
  }
  return { methods: section.methods.length, pokemon: names.size };
}

function renderResults() {
  const data = state.locationData;
  if (!data) {
    els.resultsTitle.textContent = 'Pokémon de la zona';
    els.resultsSubtitle.textContent = 'Seleccioná una ruta para ver los encuentros.';
    els.resultsMeta.innerHTML = '';
    els.resultsContent.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🗺️</div>
        <h3>Ninguna ruta seleccionada</h3>
        <p class="muted">Hacé click en una ruta del mapa o en la lista para cargar los Pokémon disponibles, su nivel y probabilidad.</p>
      </div>`;
    return;
  }

  const section = getSelectedSection();
  els.resultsTitle.textContent = data.name;
  els.resultsSubtitle.textContent = section
    ? `Pokémon disponibles en esta ubicación (Generación ${section.generation}).`
    : 'No se encontraron datos de encuentros para esta ubicación.';

  if (!section) {
    els.resultsMeta.innerHTML = '';
    els.resultsContent.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🔎</div>
        <h3>Sin datos de encuentros</h3>
        <p class="muted">Pokémon Database no tiene encuentros salvajes listados para esta ubicación, o la página tiene un formato distinto.</p>
        <p class="muted small" style="margin-top:10px;">Datos cargados desde archivos locales.</p>
      </div>`;
    return;
  }

  const summary = summarizeEncounters(section);
  els.resultsMeta.innerHTML = `
    <span class="meta-badge">${summary.pokemon} Pokémon</span>
    <span class="meta-badge">${summary.methods} métodos</span>
    <span class="meta-badge">Gen ${section.generation}</span>
  `;

  els.resultsContent.innerHTML = section.methods.map((method) => {
    // group by status
    const groups = [];
    let current = { status: null, items: [] };
    for (const enc of method.encounters) {
      const status = enc.status || null;
      if (status !== current.status && current.items.length) {
        groups.push(current);
        current = { status, items: [] };
      }
      current.status = status;
      current.items.push(enc);
    }
    if (current.items.length) groups.push(current);

    return `
      <div class="method-block">
        <h3 class="method-title">${escapeHtml(method.name)} <span class="method-count">${method.encounters.length}</span></h3>
        ${groups.map((group) => `
          ${group.status ? `<div class="status-note">${escapeHtml(group.status)}</div>` : ''}
          <div class="encounter-grid">
            ${group.items.map((enc) => renderEncounterCard(enc)).join('')}
          </div>
        `).join('')}
      </div>
    `;
  }).join('');
}

function gameBadgeClass(label) {
  const l = label.toLowerCase();
  // just a neutral style; availability is indicated by off class
  return '';
}

function renderEncounterCard(enc) {
  const games = (enc.games || []).slice(0, 8); // keep compact
  const details = [...(enc.details || [])];
  if (enc.detailText) details.push(enc.detailText);
  const uniqueDetails = [...new Set(details)].filter(Boolean);

  return `
    <article class="encounter-card">
      <div class="encounter-sprite">
        <img src="${imagePath(enc.image)}" alt="${escapeHtml(enc.pokemonName)}" loading="lazy"
             data-icon="${imagePath(enc.icon)}" onerror="this.onerror=null; this.src=this.dataset.icon; this.style.imageRendering='pixelated';" />
      </div>
      <div class="encounter-body">
        <h4 class="encounter-name">
          <span>${escapeHtml(enc.pokemonName)}</span>
        </h4>
        <div class="encounter-stats">
          <span class="stat"><strong>Nivel:</strong> ${escapeHtml(enc.level || '—')}</span>
          <span class="stat rate"><strong>Prob.:</strong> ${escapeHtml(enc.rate || '—')}</span>
        </div>
        ${uniqueDetails.length ? `
          <div class="encounter-details">
            ${uniqueDetails.map((d) => `<span class="detail-chip">${escapeHtml(d)}</span>`).join('')}
          </div>
        ` : ''}
        ${games.length ? `
          <div class="game-badges" aria-label="Juegos">
            ${games.map((g) => `<span class="game-badge ${g.available ? '' : 'off'}" title="${escapeHtml(g.label)}${g.available ? '' : ' (no aparece)'}">${escapeHtml(g.label)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    </article>
  `;
}

async function loadRegions() {
  setStatus('Cargando regiones...', 'loading');
  els.regionSelect.innerHTML = '<option value="">Cargando regiones...</option>';
  try {
    if (window.location.protocol === 'file:') {
      throw new Error('La app se abrió como archivo local (file://). Los navegadores bloquean la lectura de JSON locales en ese modo.');
    }
    const data = await fetchJson('./data/regions.json');
    state.regions = Array.isArray(data) ? data : (data.regions || []);
    if (!state.regions.length) throw new Error('No se encontraron regiones.');
    renderRegionSelect();
    onRegionChange('');
    setStatus('Listo');
  } catch (err) {
    console.error(err);
    els.layout.classList.remove('choosing-region');
    setStatus('Error', 'error');
    els.regionSelect.innerHTML = '<option value="">Error al cargar</option>';
    els.locationList.innerHTML = `<div class="error-box"><strong>No se pudieron cargar las regiones.</strong><p>${escapeHtml(err.message)}</p><p>Levantá la app con un servidor estático y abrila por <code>http://localhost</code>. Ejemplo:</p><p><code>python3 -m http.server 3000 --directory public</code></p><p>Luego abrí <code>http://localhost:3000</code>.</p></div>`;
  }
}

function onRegionChange(regionKey) {
  els.regionSelect.value = regionKey;
  els.layout.classList.toggle('choosing-region', !regionKey);
  clearTimeout(hoverTimer);
  hideTooltip();
  state.regionKey = regionKey || null;
  state.selectedSlug = null;
  state.locationData = null;
  state.selectedGeneration = null;
  els.locationSearch.value = '';
  renderGenSelect();
  renderLocationList();
  renderMap();
  zoomBar.hidden = !regionKey || !canvas.querySelector('.map-image');
  setZoom(1);
  renderResults();
  const region = getRegion();
  if (region && !REGION_MAPS[region.key]?.boxes) {
    els.mapSubtitle.textContent = `Mostrando ${region.locations.length} ubicaciones de ${region.name}. Hacé click en una para ver sus Pokémon.`;
  }
}

async function selectLocation(slug) {
  if (!slug) return;
  state.selectedSlug = slug;
  state.locationData = null;
  state.selectedGeneration = null;
  renderLocationList();
  dismissPreview();
  for (const button of canvas.querySelectorAll('[data-slug]')) {
    button.classList.toggle('active', button.dataset.slug === slug);
  }
  renderGenSelect();

  const region = getRegion();
  const loc = region?.locations.find((l) => l.slug === slug);
  const name = loc?.name || slugToLabel(slug, state.regionKey || '');

  els.resultsTitle.textContent = name;
  els.resultsSubtitle.textContent = 'Cargando encuentros...';
  els.resultsMeta.innerHTML = '';
  els.resultsContent.innerHTML = `
    <div class="loading-block">
      <div class="spinner" aria-hidden="true"></div>
      <div>Cargando Pokémon de ${escapeHtml(name)}...</div>
    </div>`;

  setStatus('Cargando ruta...', 'loading');
  try {
    const data = await fetchJson(`./data/locations/${encodeURIComponent(slug)}.json`);
    // ignore if user clicked another one meanwhile
    if (state.selectedSlug !== slug) return;
    state.locationData = data;
    // default to latest generation
    const gens = (data.sections || []).map((s) => s.generation);
    state.selectedGeneration = gens.length ? Math.max(...gens) : null;
    renderGenSelect();
    renderResults();
    setStatus('Listo');
  } catch (err) {
    console.error(err);
    if (state.selectedSlug !== slug) return;
    setStatus('Error', 'error');
    els.resultsTitle.textContent = name;
    els.resultsSubtitle.textContent = 'No se pudo cargar esta ubicación.';
    els.resultsMeta.innerHTML = '';
    els.resultsContent.innerHTML = `
      <div class="error-box">
        <strong>Error al cargar la ubicación.</strong>
        <p>${escapeHtml(err.message)}</p>
        <p>Verificá que exista el archivo local <code>public/data/locations/${escapeHtml(slug)}.json</code>.</p>
      </div>`;
  }
}

// Tooltip / hover preview
async function showTooltipForSlug(slug, anchorEl) {
  const region = getRegion();
  const loc = region?.locations.find((l) => l.slug === slug);
  const name = loc?.name || slug;

  els.mapTooltip.hidden = false;
  els.mapTooltip.innerHTML = `
    <h4>${escapeHtml(name)}</h4>
    <p class="tt-sub">Cargando vista rápida...</p>
    <div class="tt-loading">Buscando Pokémon...</div>
  `;
  positionTooltip(anchorEl);

  try {
    const data = await fetchJson(`./data/locations/${encodeURIComponent(slug)}.json`);
    // if tooltip no longer relevant, skip
    if (els.mapTooltip.dataset.slug !== slug) return;

    const latest = (data.sections || []).slice().sort((a, b) => b.generation - a.generation)[0];
    if (!latest) {
      els.mapTooltip.innerHTML = `
        <h4>${escapeHtml(name)}</h4>
        <p class="tt-sub">Sin Pokémon</p>
      `;
      positionTooltip(anchorEl);
      return;
    }

    // Pick a few representative encounters
    const seen = new Set();
    const picks = [];
    for (const method of latest.methods) {
      for (const enc of method.encounters) {
        const key = enc.pokemonSlug || enc.pokemonName;
        if (seen.has(key)) continue;
        seen.add(key);
        picks.push({ ...enc, method: method.name });
        if (picks.length >= 5) break;
      }
      if (picks.length >= 5) break;
    }
    const total = summarizeEncounters(latest).pokemon;

    els.mapTooltip.innerHTML = `
      <h4>${escapeHtml(name)}</h4>
      <p class="tt-sub">Gen ${latest.generation} · ${total} Pokémon · click para ver detalle</p>
      <div class="tt-pokemon-list">
        ${picks.map((p) => `
          <div class="tt-pokemon">
            <img src="${imagePath(p.image)}" alt="${escapeHtml(p.pokemonName)}" loading="lazy"
                 data-icon="${imagePath(p.icon)}" onerror="this.onerror=null; this.src=this.dataset.icon;" />
            <div class="tt-pokemon-info">
              <span class="tt-pokemon-name">${escapeHtml(p.pokemonName)}</span>
              <span class="tt-pokemon-meta">Nivel ${escapeHtml(p.level || '—')} · ${escapeHtml(p.rate || '—')}</span>
            </div>
          </div>
        `).join('')}
      </div>
      ${total > picks.length ? `<div class="tt-more">+${total - picks.length} más en el detalle</div>` : ''}
    `;
    positionTooltip(anchorEl);
  } catch (err) {
    if (els.mapTooltip.dataset.slug !== slug) return;
    els.mapTooltip.innerHTML = `
      <h4>${escapeHtml(name)}</h4>
      <p class="tt-sub">No se pudo cargar la vista rápida.</p>
      <div class="tt-more">Click para intentar abrir el detalle.</div>
    `;
    positionTooltip(anchorEl);
  }
}

function positionTooltip(anchorEl) {
  if (!anchorEl || els.mapTooltip.hidden) return;
  const wrap = document.getElementById('map-wrap');
  const wrapRect = wrap.getBoundingClientRect();
  const anchorRect = anchorEl.getBoundingClientRect();

  // Default: to the right and slightly above the anchor
  let left = anchorRect.right - wrapRect.left + 12;
  let top = anchorRect.top - wrapRect.top - 10;

  // measure
  const ttRect = els.mapTooltip.getBoundingClientRect();
  const width = ttRect.width || 300;
  const height = ttRect.height || 220;

  if (left + width > wrapRect.width - 8) {
    left = anchorRect.left - wrapRect.left - width - 12;
  }
  if (left < 8) left = 8;
  if (top + height > wrapRect.height - 8) top = wrapRect.height - height - 8;
  if (top < 8) top = 8;

  els.mapTooltip.style.left = `${left}px`;
  els.mapTooltip.style.top = `${top}px`;
}

function hideTooltip() {
  els.mapTooltip.hidden = true;
  els.mapTooltip.dataset.slug = '';
}

// The image and its overlay share one size and the canvas scrolls them together.
const canvas = els.mapCanvas;
const zoomBar = document.getElementById('map-zoom');
const zoomIn = document.getElementById('zoom-in');
const zoomOut = document.getElementById('zoom-out');
const zoomReset = document.getElementById('zoom-reset');
const zoomLevel = document.getElementById('zoom-level');
const maxZoom = 5;
let zoom = 1;
let drag = null;
let pinch = null;
let tapTarget = null;

function dismissPreview() {
  clearTimeout(hoverTimer);
  hideTooltip();
}

function setZoom(value, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  const next = Math.max(1, Math.min(maxZoom, value));
  const ratio = next / zoom;
  const left = (canvas.scrollLeft + x) * ratio - x;
  const top = (canvas.scrollTop + y) * ratio - y;
  dismissPreview();
  zoom = next;
  canvas.style.setProperty('--map-size', zoom * 100 + '%');
  canvas.classList.toggle('zoomed', zoom > 1);
  canvas.scrollTo(left, top);
  zoomLevel.value = Math.round(zoom * 100) + '%';
  zoomOut.disabled = zoomReset.disabled = zoom === 1;
  zoomIn.disabled = zoom === maxZoom;
}

zoomIn.onclick = () => setZoom(zoom + 0.5);
zoomOut.onclick = () => setZoom(zoom - 0.5);
zoomReset.onclick = () => setZoom(1);
canvas.addEventListener('scroll', dismissPreview);
canvas.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === '+' || event.key === '=') setZoom(zoom + 0.5);
  else if (event.key === '-') setZoom(zoom - 0.5);
  else if (event.key === '0') setZoom(1);
  else return;
  event.preventDefault();
});

canvas.addEventListener('wheel', (event) => {
  if (zoomBar.hidden || !event.deltaY) return;
  const atLimit = (zoom === 1 && event.deltaY > 0) || (zoom === maxZoom && event.deltaY < 0);
  if (atLimit && !event.ctrlKey) return;
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const delta = event.deltaMode === 0 ? event.deltaY : event.deltaY * 16;
  setZoom(zoom * Math.exp(-delta * 0.003), event.clientX - rect.left, event.clientY - rect.top);
}, { passive: false });

// Capture only after actual movement so normal clicks still reach the location.
canvas.addEventListener('pointerdown', (event) => {
  // Mobile browsers may retarget a tap on a narrow road to a nearby button.
  tapTarget = null;
  if (event.pointerType === 'touch') {
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    if (canvas.contains(hit)) tapTarget = hit.closest('[data-slug], [data-empty-town]');
    return;
  }
  if (zoom === 1 || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
    left: canvas.scrollLeft, top: canvas.scrollTop, moving: false };
});
canvas.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moving) {
    if (Math.hypot(dx, dy) < 5) return;
    drag.moving = true;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
    dismissPreview();
  }
  canvas.scrollTo(drag.left - dx, drag.top - dy);
});
function endDrag(event) {
  if (event.pointerId !== drag?.id) return;
  drag = null;
  canvas.classList.remove('dragging');
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

// Single-finger panning uses native scrolling. Pinch around the finger midpoint.
function pinchDistance(a, b) {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
canvas.addEventListener('touchstart', ({ touches }) => {
  if (touches.length !== 2 || zoomBar.hidden) return;
  const [a, b] = touches;
  const rect = canvas.getBoundingClientRect();
  pinch = { zoom, distance: Math.max(1, pinchDistance(a, b)),
    x: (a.clientX + b.clientX) / 2 - rect.left,
    y: (a.clientY + b.clientY) / 2 - rect.top };
}, { passive: true });
canvas.addEventListener('touchmove', (event) => {
  if (!pinch || event.touches.length !== 2) return;
  event.preventDefault();
  const [a, b] = event.touches;
  setZoom(pinch.zoom * pinchDistance(a, b) / pinch.distance, pinch.x, pinch.y);
}, { passive: false });
canvas.addEventListener('touchend', () => { pinch = null; });
canvas.addEventListener('touchcancel', () => { pinch = null; });

// Events
els.regionOptions.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-region]');
  if (!btn) return;
  onRegionChange(btn.dataset.region);
  els.regionSelect.focus({ preventScroll: true });
});

els.regionSelect.addEventListener('change', (e) => {
  onRegionChange(e.target.value);
});

els.locationSearch.addEventListener('input', () => {
  renderLocationList();
});

els.locationList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-slug]');
  if (!btn) return;
  selectLocation(btn.dataset.slug);
  if (zoom > 1) {
    const target = canvas.querySelector('.active[data-slug]');
    if (target) {
      const rect = target.getBoundingClientRect();
      const frame = canvas.getBoundingClientRect();
      canvas.scrollBy(rect.left + rect.width / 2 - frame.left - frame.width / 2,
        rect.top + rect.height / 2 - frame.top - frame.height / 2);
    }
  }
});

function showEmptyTown(btn) {
  clearTimeout(hoverTimer);
  els.mapTooltip.dataset.slug = '';
  els.mapTooltip.innerHTML = `<h4>${escapeHtml(btn.dataset.name)}</h4><p class="tt-sub">Sin Pokémon</p>`;
  els.mapTooltip.hidden = false;
  positionTooltip(btn);
}

els.mapCanvas.addEventListener('focusin', (e) => {
  if (e.target.matches('[data-empty-town]')) showEmptyTown(e.target);
});
els.mapCanvas.addEventListener('focusout', (e) => {
  if (e.target.matches('[data-empty-town]')) hideTooltip();
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('[data-empty-town]') && !els.mapTooltip.dataset.slug) hideTooltip();
});
els.mapCanvas.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideTooltip();
});

els.mapCanvas.addEventListener('click', (e) => {
  const target = e.pointerType === 'touch' && tapTarget?.isConnected ? tapTarget : e.target;
  tapTarget = null;
  const btn = target.closest('[data-slug], [data-empty-town]');
  if (!btn) return;
  if (btn.hasAttribute('data-empty-town')) return showEmptyTown(btn);
  selectLocation(btn.dataset.slug);
});

let hoverTimer = null;
els.mapCanvas.addEventListener('pointerover', (e) => {
  if (drag?.moving || pinch || e.pointerType === 'touch') return;
  const town = e.target.closest('[data-empty-town]');
  if (town) return showEmptyTown(town);
  const btn = e.target.closest('[data-slug]');
  if (!btn) return;
  const slug = btn.dataset.slug;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => {
    els.mapTooltip.dataset.slug = slug;
    showTooltipForSlug(slug, btn);
  }, 180);
});

els.mapCanvas.addEventListener('pointermove', (e) => {
  const btn = e.target.closest('[data-slug]');
  if (!btn) {
    // don't hide immediately when moving within canvas; only hide when leaving markers
    return;
  }
  // reposition in case of layout shifts
  if (!els.mapTooltip.hidden && els.mapTooltip.dataset.slug === btn.dataset.slug) {
    positionTooltip(btn);
  }
});

els.mapCanvas.addEventListener('pointerleave', () => {
  clearTimeout(hoverTimer);
  hideTooltip();
});

els.mapCanvas.addEventListener('pointerout', (e) => {
  const btn = e.target.closest('[data-slug], [data-empty-town]');
  if (!btn) return;
  // if moving to another marker, let pointerover handle it
  const to = e.relatedTarget?.closest?.('[data-slug]');
  if (to && btn.hasAttribute('data-slug')) return;
  clearTimeout(hoverTimer);
  hideTooltip();
});

els.genSelect.addEventListener('change', (e) => {
  const val = Number(e.target.value);
  state.selectedGeneration = Number.isFinite(val) ? val : null;
  renderResults();
});

// Init
loadRegions();
