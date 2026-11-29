# EcoCommute — Frontend (Angular 18 + Landing Page)

Repositorio Frontend de **EcoCommute Lima** desacoplado del repositorio Backend (`https://github.com/lappwv/eco-commute`), desplegado en **GitHub Pages** y compatible con **Vercel**.

## URLs en Producción

- **Landing Page Pública (Vercel):** `https://eco-commute-frontend.vercel.app/` · Mirror GitHub Pages: `https://lappwv.github.io/eco-commute/`
- **Web App SPA (Angular 18 + Angular Material + Leaflet):** `https://eco-commute-frontend.vercel.app/app/` · Mirror GitHub Pages: `https://lappwv.github.io/eco-commute/app/`
- **Backend REST API (Spring Boot 3.3.3 + PostgreSQL 16 en Render):** `https://ecocommute-backend-a14m.onrender.com/swagger-ui.html`

## Estructura y Características Principales

- `landing/` — Landing page pública responsive (HTML5, CSS3, JS ES6+, calculadora interactiva de CO₂, mapa Leaflet e i18n `es_419`/`en_US`).
- `frontend-angular/` — Aplicación Web SPA en **Angular 18 + TypeScript + Angular Material + Leaflet**:
  - **Buscador Autocompletable de todo Lima (`MatAutocomplete` + `LimaPlacesService`):** Geocodificación en vivo con **OpenStreetMap Nominatim + Photon API** y catálogo instantáneo (`0ms`) de los **43 distritos de Lima Metropolitana y Callao**, botón `✕` de limpieza en 1 clic, botón `⇅ Invertir origen y destino` y pines `A` y `B` arrastrables en el mapa.
  - **Planificador Multimodal OSRM + IA (`Google Gemini 2.5 Flash`):** Comparativa en tiempo real de Corredor Verde IA, Ruta Directa y Auto Particular.
  - **Bitácora CRUD de Viajes (`/trips`):** Vista previa sincronizada con `CarbonEmissionService`, filtros por medio y periodo, edición inline (`PUT`) y eliminación (`DELETE`) con diálogo de confirmación (`ConfirmDialogComponent`).
  - **Dashboard, Gamificación, Ranking Interdistrital y Canjes (`ECO-XXXXXX`):** Reportes semanales, medallas, ranking ciudadano e interdistrital (`GROUP BY` distrito), canje de cupones y consola administrativa RBAC (`ROLE_ADMIN`).
- `build.mjs` / `vercel.json` — Build unificado que compila Angular y empaqueta la landing y la SPA en `dist/`.

## Desarrollo local

```bash
npm run install:app
npm start
```

## Pruebas unitarias (Karma + Jasmine)

```bash
npm --prefix frontend-angular test -- --watch=false --browsers=ChromeHeadless
```

## Build de producción (Vercel)

```bash
npm run build
```
