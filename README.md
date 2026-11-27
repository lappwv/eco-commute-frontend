# EcoCommute — Frontend

Frontend de **EcoCommute Lima** separado del repositorio backend (`lappwv/eco-commute`), listo para desplegar en Vercel.

## Estructura

- `landing/` — Landing page pública (HTML5, CSS3, JS ES6+, mapa interactivo e i18n `es_419`/`en_US`), servida en `/`.
- `frontend-angular/` — Aplicación Web SPA en Angular 18 + Angular Material + Leaflet, servida en `/app/`.
- `build.mjs` / `vercel.json` — Build unificado que compila Angular con `--base-href /app/` y empaqueta la landing y la SPA en `dist/`.

## Backend

Por defecto la aplicación consume la API desplegada en Render:

- `https://ecocommute-backend-a14m.onrender.com`

## Desarrollo local

```bash
npm run install:app
npm start
```

## Build de producción (Vercel)

```bash
npm run build
```
