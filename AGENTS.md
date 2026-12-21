# Guía para trabajar en Pokémon por Ruta

Estas instrucciones aplican a todo el proyecto. Mantené el sitio publicable copiando únicamente `public/` a la raíz de un servidor estático. La consulta de encuentros debe funcionar con los JSON y las imágenes locales, sin depender de una API ni de servicios externos.

## Ejecutar en local

Desde la raíz del proyecto, ejecutá lo siguiente y abrí http://localhost:3000.

```sh
python3 -m http.server 3000 --directory public
```

La aplicación usa `fetch` y rechaza `file://`. No hay paso de compilación ni dependencias para instalar. Si tenés Node y npm, `npm start` y `npm run dev` ejecutan el servidor opcional de `server.js`. Sus rutas `/api/*` son independientes del flujo del frontend.

## Cambios en la interfaz

- Editá la estructura en `public/index.html`, los estilos en `public/styles.css` y la lógica en `public/app.js`. Usá JavaScript nativo y mantené el voseo en los textos de la interfaz.
- Si cambiás identificadores del HTML, revisá las referencias en `els` y los demás usos de `getElementById`. Para insertar datos en el DOM usá `textContent` o `escapeHtml` en plantillas HTML.
- La lista y el mapa usan botones con `data-slug` y comparten `selectLocation`. Conservá la comprobación de `state.selectedSlug` después de cargar un JSON para que una respuesta tardía no reemplace la selección actual.
- En `REGION_MAPS`, las claves de región y los identificadores de ubicación deben coincidir con `public/data/regions.json`. Revisá `renderMap` al cambiar imágenes o posiciones.

| Modo del mapa | Cómo se activa | Ejemplo |
| --- | --- | --- |
| Áreas clickeables | Cada entrada de `boxes` usa `[slug, izquierda, arriba, ancho, alto]` en píxeles de la imagen original. Un sexto valor opcional define los puntos del polígono en coordenadas relativas al rectángulo, como en Oreburgh y Eterna. Las últimas se dibujan encima. | Kanto, imagen `kanto-labeled.jpg` de 1200 × 900 y Johto, `johto-hgss.svg` con coordenadas del original de 538 × 371. Hoenn usa `hoenn-routes.png` de 1920 × 1080 y Sinnoh, `sinnoh-routes.svg` con coordenadas de 216 × 168. Unova usa `unova-routes.svg` con coordenadas de 256 × 168. Kalos usa `kalos-routes.png` con coordenadas de 2000 × 1312, Alola usa `alola-routes.png` con coordenadas de 2000 × 998 y Galar usa `galar-hd.webp` con coordenadas de 728 × 1420. Hisui usa `hisui-routes.png` con coordenadas de 1280 × 720 y Paldea usa `paldea-routes.png` con coordenadas de 1024 × 1024 |
| Marcadores | Sin rectángulos, con al menos 8 ubicaciones en `coords` y sin `generic`. Cada punto usa porcentajes `[x, y]`. | Disponible para mapas con coordenadas |
| Grilla de botones | Sin rectángulos, con `generic: true` o menos de 8 ubicaciones posicionadas. | Disponible para regiones sin posiciones |

Si reemplazás un mapa, ajustá `size` para Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar, Hisui y Paldea o `aspect` para las demás regiones y verificá la alineación al cambiar el ancho de pantalla. En Kalos, Alola y Galar, `mapCircle` define los marcadores por centro y radio, y `mapSegment` dibuja caminos entre dos puntos. En Alola y Galar, `mapPath` une varios tramos en un solo polígono siguiendo el centro del camino. En Hisui y Paldea, `mapCircle` define las áreas de selección y `showDots` marca sus centros. En Hisui, `showUnpositioned` permite abrir las distorsiones sin fijarlas en un lugar. Para símbolos sin ficha, usá `placesWithoutData` con entradas `[nombre, izquierda, arriba, ancho, alto]` y los puntos del polígono cuando corresponda. Conservá el acceso por la lista lateral a las ubicaciones sin posición.

## Datos e imágenes

`public/data/regions.json` contiene regiones con `key`, `name` y `locations`. Cada ubicación tiene un `name` y un `slug` que identifica su archivo `public/data/locations/<slug>.json`. El mismo `slug` debe figurar dentro del archivo.

Tomá `kanto-route-1.json` como ejemplo. Cada elemento de `sections` representa una generación y contiene `methods`. Cada método agrupa sus `encounters`. Conservá los rangos de nivel, las probabilidades, la disponibilidad por juego y las condiciones tal como vienen en los datos.

Para cambios de interfaz, usá los datos existentes. Si la tarea requiere regenerarlos, revisá primero el enlace simbólico `data -> public/data` y respaldá los archivos que vayas a reemplazar. Los scripts requieren red y Node con `fetch` global. Si `node` no está en el PATH de este entorno, usá `/usr/lib/chatgpt/resources/node`.

1. Revisá la extracción de Pokémon Database en `lib/pokedex.js`. Ejecutá `node scripts/scrape.js` para reconstruir el índice y descargar ubicaciones. Por defecto omite archivos existentes con el mismo `slug` y al menos un encuentro. Usá `--force` solo si querés volver a descargarlos.
2. **Cuidado con `--region`**. Reemplaza `regions.json` y `manifest.json` con la selección filtrada, incluso sin `--force`. Esto también ocurre con `npm run scrape:region`, que selecciona Kanto. Para una prueba parcial trabajá sobre una copia aislada que conserve el enlace relativo.
3. Ejecutá `node scripts/download-images.js` para descargar recursos en `public/images/` y reescribir las referencias en los JSON de ubicaciones. Verificá las rutas locales de ilustraciones e iconos y los mapas configurados en `REGION_MAPS`.
4. Revisá `failed` en `public/data/manifest.json` y `public/data/images-manifest.json`. Si falla una ubicación o no se extraen encuentros, el script de extracción termina con código de error y conserva el archivo anterior de esa ubicación.

## Verificación antes de entregar

Ejecutá `node --test` para probar el extractor y la integridad de los datos locales. Elegí las comprobaciones según el cambio y comunicá cuáles ejecutaste.

- Para JavaScript, ejecutá `node --check public/app.js` y repetí el comando para cada archivo JS modificado.
- Para datos, comprobá que cada ubicación del índice tenga un JSON válido con el mismo `slug` y que sigan disponibles las regiones esperadas.
- Para la interfaz, probá Kanto → Route 1 desde el mapa y desde la búsqueda. Verificá la vista previa al pasar el puntero, la generación más reciente por defecto y el cambio de generación con sus encuentros.
- Si tocaste navegación o mapas, probá también Sinnoh y Unova, cambiá rápido de ubicación y comprobá que se muestre la última selección. Revisá la lista y el mapa en escritorio y móvil, y buscá errores de consola o recursos con respuesta 404.
