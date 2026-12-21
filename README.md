# Pokémon por Ruta (sitio estático)

Web estática para explorar regiones de Pokémon y ver qué Pokémon aparecen en cada ruta/zona (nivel y probabilidad), usando datos locales.

## Qué incluye

- Selector de regiones.
- Mapa por región con zonas/rutas clickeables.
- Detalle de encuentros por método y generación (Pokémon, nivel, probabilidad, juegos/condiciones cuando aplica).
- Tooltip al pasar el mouse por una zona.
- Datos e imágenes guardados localmente en `public/`.

## Zoom del mapa

Usá los botones **+** y **−**, la rueda del mouse sobre el mapa o el gesto de dos dedos para cambiar el zoom entre el 100 % y el 500 %. Arrastrá el mapa ampliado para recorrerlo. Con el foco en el mapa también podés usar las teclas `+`, `-` y `0` para acercar, alejar o restablecer la vista.

El zoom se conserva al elegir una ubicación. Si la elegís desde la lista, el mapa ampliado se desplaza hasta ella. Al cambiar de región volvés al 100 %.

## Ejecutar (100% estático)

No se necesita Node para correr la app. Cualquier servidor estático sirve:

```bash
python3 -m http.server 3000 --directory public
```

Abrir: `http://localhost:3000`

> También podés usar `npx serve public` o cualquier otro static server, pero no es necesario.

## Publicar en GitHub Pages

El flujo `.github/workflows/pages.yml` verifica el JavaScript y ejecuta las pruebas antes de publicar únicamente el contenido de `public/`. Se ejecuta con cada push a `main` y también se puede iniciar manualmente. No requiere instalar dependencias ni guardar tokens en el proyecto.

1. Creá un [repositorio vacío en GitHub](https://github.com/new) llamado `pokemon-by-route`. Para usar GitHub Free, elegí visibilidad pública. Esto hace visibles también el código y los archivos del repositorio.
2. En **Settings → Pages → Build and deployment → Source**, elegí **GitHub Actions**. Si GitHub todavía no ofrece esta opción, hacelo después del primer push y volvé a ejecutar el flujo.
3. Desde la raíz del proyecto, reemplazá los valores de ejemplo por tu nombre, tu correo de GitHub (puede ser el privado de tipo `noreply`) y tu usuario. Los dos primeros comandos configuran la identidad solo en este repositorio.

```sh
git config user.name "TU NOMBRE"
git config user.email "TU CORREO"
git remote add origin https://github.com/TU-USUARIO/pokemon-by-route.git
git add .
git commit -m "Preparar Pokémon por Ruta para GitHub Pages"
git push -u origin main
```

4. En **Actions → Publicar en GitHub Pages**, revisá el resultado del despliegue. Para repetirlo, elegí **Run workflow** sobre `main`. La URL habitual es `https://TU-USUARIO.github.io/pokemon-by-route/`.

Para publicar cambios posteriores, hacé commit y push a `main`. Mantené las referencias del sitio relativas al directorio de la página. La función `imagePath` adapta las rutas `/images/` de los JSON tanto en la raíz de un servidor como en un subdirectorio.

## Estructura

- `public/index.html` — UI
- `public/styles.css` — estilos
- `public/app.js` — lógica frontend (lee JSON local)
- `public/data/regions.json` — índice de regiones/ubicaciones
- `public/data/locations/*.json` — encuentros por ubicación
- `public/images/artwork/*.jpg` — artwork de Pokémon
- `public/images/icons/*.png` — iconos de Pokémon
- `public/images/maps/*` — mapas de regiones (algunos PNG, otros SVG genéricos locales)

## Regenerar datos (opcional, requiere Node)

Los scripts de scraping/descarga usan Node (en este entorno: `/usr/lib/chatgpt/resources/node`).

```bash
# 1) Descargar/actualizar datos de ubicaciones desde pokemondb.net
/usr/lib/chatgpt/resources/node scripts/scrape.js

# 2) Descargar imágenes y reescribir los JSON para apuntar a /images/...
/usr/lib/chatgpt/resources/node scripts/download-images.js
```

`scripts/scrape.js` escribe en `data/` (en este repo `data` apunta a `public/data`).
`scripts/download-images.js` descarga imágenes en `public/images/` y reescribe `public/data/locations/*.json`.

## Nota sobre imágenes de mapas

Algunos mapas regionales se descargaron como PNG localmente. Para regiones donde no se pudo obtener un mapa remoto con licencia/descarga directa en esta sesión, se usan SVGs locales genéricos (el selector de rutas sigue funcionando por mapa/lista).

El [mapa de Kanto](https://i.pinimg.com/1200x/db/c7/d2/dbc7d22d237ed011d94baca836c59f1b.jpg) se guarda en `public/images/maps/kanto-labeled.jpg` (1200 × 900). Podés seleccionar los caminos, las ciudades en rojo y los lugares de interés en azul. Las demás ubicaciones están en la lista lateral.

El mapa de Johto usa `public/images/maps/johto-hgss.svg` (vectorial). Las áreas clickeables conservan las coordenadas de la imagen original `johto-hgss.png` (538 × 371). Las rutas 29 a 48, las ciudades y los lugares de interés se seleccionan desde el mapa. Tin Tower, Sinjoh Ruins y Roaming Johto están disponibles en la lista lateral.

El mapa de Hoenn usa `public/images/maps/hoenn-routes.png` (1920 × 1080). Permite seleccionar las rutas 101 a 134 y otras 13 ubicaciones. La lista incluye las 78 ubicaciones con datos. Oldale, Verdanturf, Mauville, Lavaridge y Fallarbor muestran su nombre y «Sin Pokémon» al pasar el mouse o tocar el marcador.

El mapa de Sinnoh usa `public/images/maps/sinnoh-routes.svg` (1728 × 1344). El trazado conserva los 45 colores de `sinnoh-original.png` (216 × 168), incluidos los brillos y las sombras del relieve. Las áreas interactivas usan las coordenadas originales. Incluye las rutas 201 a 230 y conserva las 91 ubicaciones en la lista.

El mapa de Unova usa `public/images/maps/unova-routes.svg` (4096 × 2688). Las rutas y los marcadores son vectoriales. El fondo se amplió a partir de `unova-original.png` (256 × 168). La copia PNG está en `exports/unova-4096.png`. Se pueden consultar las rutas 1 a 23 y otras 44 ubicaciones. Black City ocupa la mitad izquierda de su marcador y White Forest la derecha. La lista incluye las 71 fichas, también Cold Storage, Nature Preserve, Nature Sanctuary y Roaming Unova.

El mapa de Kalos usa `public/images/maps/kalos-routes.png` (4000 × 2624). Las áreas interactivas usan las coordenadas de `kalos-original.png` (2000 × 1312). Las rutas 2 a 22 tienen encuentros. La Ruta 1 y otros siete lugares sin ficha muestran su nombre y «Sin Pokémon». Las 50 ubicaciones con datos se pueden consultar en la lista.

El mapa de Alola usa `public/images/maps/alola-routes.png` (4000 × 1996). Las áreas interactivas siguen las coordenadas de `alola-original.png` (2000 × 998). Podés seleccionar las 17 rutas numeradas y otras 38 ubicaciones en el mapa. Po Town y Battle Tree muestran «Sin Pokémon». Las 80 fichas están disponibles en la lista y el buscador.

El mapa de Galar usa `public/images/maps/galar-hd.webp` (3640 × 7100) y conserva las coordenadas de `galar-original.jpg` (728 × 1420). Las 63 fichas incluyen las rutas 1 a 10, el Área Silvestre, la Isla de la Armadura y las Nieves de la Corona. Los límites de las zonas sin rótulos son aproximados. Once lugares sin ficha muestran su nombre y «Sin Pokémon».

El mapa de Hisui usa `public/images/maps/hisui-routes.png` (2560 × 1440) con coordenadas de `hisui-original.png` (1280 × 720). Los puntos indican las posiciones aproximadas de 80 ubicaciones con encuentros y de los asentamientos Pearl y Diamond sin ficha. El botón «Space-Time Distortion» permite consultar los encuentros de las distorsiones en las cinco zonas.

El mapa de Paldea usa `public/images/maps/paldea-routes.png` (2048 × 2048) con coordenadas de `paldea-original.png` (1024 × 1024). Los puntos dan acceso a las 28 fichas de encuentros. Las 11 localidades sin ficha muestran su nombre y «Sin Pokémon». Cada punto de una provincia o un mar representa el área completa.
