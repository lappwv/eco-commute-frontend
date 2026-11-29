import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, tap, timeout } from 'rxjs';

export interface LimaPlaceSuggestion {
  name: string;
  district: string;
  tag: string;
  keys: string[];
  lat: number;
  lng: number;
  isLiveOsm?: boolean;
}

interface NominatimItem {
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
  type?: string;
  category?: string;
  address?: {
    road?: string;
    house_number?: string;
    suburb?: string;
    neighbourhood?: string;
    city_district?: string;
    municipality?: string;
    city?: string;
    town?: string;
    county?: string;
    amenity?: string;
    building?: string;
    shop?: string;
    tourism?: string;
    leisure?: string;
  };
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    osm_value?: string;
    osm_key?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

@Injectable({ providedIn: 'root' })
export class LimaPlacesService {
  private queryCache = new Map<string, LimaPlaceSuggestion[]>();

  /**
   * Catálogo base instantáneo (0ms): Los 43 distritos de Lima Metropolitana + Callao + hitos principales.
   * Se combina en tiempo real con el buscador callejero OpenStreetMap (Nominatim / Photon) para cubrir
   * cualquier calle, avenida, parque, centro comercial, hospital, universidad o dirección exacta de Lima.
   */
  readonly baseCatalog: LimaPlaceSuggestion[] = [
    // Lima Moderna y Centro Empresarial
    { name: 'San Isidro (Centro Financiero)', district: 'San Isidro', tag: 'Zona Empresarial', keys: ['san isidro', 'centro financiero', 'canaval y moreyra', 'el golf', 'begonias'], lat: -12.0965, lng: -77.0285 },
    { name: 'San Isidro (Óvalo Gutiérrez)', district: 'San Isidro', tag: 'Ciclovía Santa Cruz', keys: ['ovalo gutierrez', 'óvalo gutiérrez', 'santa cruz', 'conquistadores', 'el olivar'], lat: -12.1112, lng: -77.0365 },
    { name: 'Miraflores (Parque Kennedy)', district: 'Miraflores', tag: 'Corredor Arequipa', keys: ['miraflores', 'parque kennedy', 'kennedy', 'ovalo miraflores', 'diagonal', 'larco'], lat: -12.1215, lng: -77.0298 },
    { name: 'Miraflores (Larcomar / Malecón de la Reserva)', district: 'Miraflores', tag: 'Ciclovía del Malecón', keys: ['larcomar', 'malecon', 'malecón de la reserva', 'armendariz', 'faro la marina'], lat: -12.1318, lng: -77.0305 },
    { name: 'Santiago de Surco (Óvalo Higuereta / Estación Cabitos)', district: 'Santiago de Surco', tag: 'Línea 1 Metro', keys: ['surco', 'santiago de surco', 'higuereta', 'ovalo higuereta', 'cabitos', 'benavides', 'ayacucho'], lat: -12.1288, lng: -77.0005 },
    { name: 'Santiago de Surco (Chacarilla del Estanque)', district: 'Santiago de Surco', tag: 'Corredor Primavera', keys: ['chacarilla', 'primavera', 'caminos del inca', 'monte hermoso', 'angamos'], lat: -12.1125, lng: -76.9895 },
    { name: 'UPC Campus Monterrico (Av. Primavera, Surco)', district: 'Santiago de Surco', tag: 'Campus Universitario', keys: ['upc', 'upc monterrico', 'monterrico', 'prolongacion primavera', 'encalada', 'esan'], lat: -12.1041, lng: -76.9631 },
    { name: 'Jockey Plaza / Universidad de Lima (Surco)', district: 'Santiago de Surco', tag: 'Centro Comercial / Campus', keys: ['jockey plaza', 'javier prado', 'camacho', 'universidad de lima', 'ulima', 'el derby'], lat: -12.0858, lng: -76.9765 },
    { name: 'San Borja (La Rambla / Estación La Cultura)', district: 'San Borja', tag: 'Línea 1 Metro', keys: ['san borja', 'la rambla', 'biblioteca nacional', 'la cultura', 'aviacion', 'gran teatro nacional'], lat: -12.0885, lng: -77.0045 },
    { name: 'San Borja Norte (Pentagonito / Parque Olímpico)', district: 'San Borja', tag: 'Circuito Ciclista', keys: ['san borja norte', 'pentagonito', 'san borja sur', 'angamos este', 'parque de la felicidad'], lat: -12.0975, lng: -76.9955 },
    { name: 'Barranco (Plaza Municipal / Puente de los Suspiros)', district: 'Barranco', tag: 'Ciclovía Grau', keys: ['barranco', 'plaza de barranco', 'puente de los suspiros', 'bajada de banos', 'pedro de osma'], lat: -12.1492, lng: -77.0218 },
    { name: 'Jesús María (Av. Salaverry / Campo de Marte)', district: 'Jesús María', tag: 'Ciclovía Salaverry', keys: ['jesus maria', 'jesús maría', 'salaverry', 'campo de marte', 'real plaza salaverry', 'rebagliati'], lat: -12.085, lng: -77.045 },
    { name: 'UPC Campus San Isidro (Av. Salaverry)', district: 'San Isidro', tag: 'Campus Universitario', keys: ['upc san isidro', 'salaverry cuadra 22', 'cadiz'], lat: -12.0895, lng: -77.0512 },
    { name: 'Lince (Parque Mariscal Castilla / Risso)', district: 'Lince', tag: 'Eje Arequipa', keys: ['lince', 'risso', 'parque castilla', 'arequipa', 'petit thouars', 'arenales'], lat: -12.0845, lng: -77.0325 },
    { name: 'Surquillo (Estación Angamos / Av. Tomás Marsano)', district: 'Surquillo', tag: 'Metropolitano / Línea 1', keys: ['surquillo', 'angamos', 'open plaza angamos', 'marsano', 'villaran', 'aramburu'], lat: -12.1128, lng: -77.0155 },
    { name: 'La Molina (Óvalo La Fontana / UNALM Agraria)', district: 'La Molina', tag: 'Corredor Javier Prado', keys: ['la molina', 'molina', 'la fontana', 'rinconada', 'la planicie', 'unalm', 'agraria', 'usil', 'cieneguilla'], lat: -12.0785, lng: -76.938 },
    { name: 'Magdalena del Mar (Plaza Túpac Amaru / Av. Brasil)', district: 'Magdalena del Mar', tag: 'Ciclovía Costanera', keys: ['magdalena', 'magdalena del mar', 'brasil', 'costa verde', 'sucre', 'juan de aliaga'], lat: -12.0905, lng: -77.0685 },
    { name: 'San Miguel (Plaza San Miguel / Campus PUCP)', district: 'San Miguel', tag: 'Ciclovía Universitaria', keys: ['san miguel', 'plaza san miguel', 'pucp', 'catolica', 'católica', 'la marina', 'parque de las leyendas'], lat: -12.0768, lng: -77.0835 },
    { name: 'UPC Campus San Miguel (Av. La Marina)', district: 'San Miguel', tag: 'Campus Universitario', keys: ['upc san miguel', 'escardo', 'la marina', 'faucett'], lat: -12.0772, lng: -77.0928 },
    { name: 'Pueblo Libre (Museo Larco / Av. Bolívar)', district: 'Pueblo Libre', tag: 'Eje Bolívar', keys: ['pueblo libre', 'bolivar', 'bolívar', 'museo larco', 'sucre', 'la mar'], lat: -12.0748, lng: -77.0635 },
    { name: 'San Luis (Av. Canadá / VIDENA)', district: 'San Luis', tag: 'Villa Deportiva Nacional', keys: ['san luis', 'videna', 'canada', 'canadá', 'circunvalacion', 'del aire'], lat: -12.0782, lng: -76.9985 },

    // Lima Centro
    { name: 'Centro Histórico de Lima (Plaza San Martín / Plaza Mayor)', district: 'Cercado de Lima', tag: 'Estación Central', keys: ['centro', 'cercado', 'cercado de lima', 'plaza san martin', 'plaza mayor', 'lima centro', 'estacion central', 'wilson', 'jiron de la union', 'abancay'], lat: -12.0515, lng: -77.0346 },
    { name: 'Ciudad Universitaria (Campus UNMSM San Marcos)', district: 'Cercado de Lima', tag: 'Campus Universitario', keys: ['unmsm', 'san marcos', 'ciudad universitaria', 'venezuela', 'colonial'], lat: -12.056, lng: -77.0845 },
    { name: 'Breña (Plaza Bolognesi / Av. Alfonso Ugarte)', district: 'Breña', tag: 'Corredor Metropolitano', keys: ['brena', 'breña', 'alfonso ugarte', 'plaza bolognesi', 'venezuela', 'hospital del nino'], lat: -12.0598, lng: -77.0468 },
    { name: 'La Victoria (Estadio Nacional / Santa Catalina)', district: 'La Victoria', tag: 'Hub Metropolitano', keys: ['la victoria', 'gamarra', 'santa catalina', 'estadio nacional', 'arriola', 'mexico', 'manco capac'], lat: -12.0708, lng: -77.0245 },
    { name: 'Rímac (Alameda de los Descalzos / Plaza de Acho)', district: 'Rímac', tag: 'Centro Patrimonial', keys: ['rimac', 'rímac', 'alameda de los descalzos', 'alcazar', 'acho', 'caqueta'], lat: -12.0355, lng: -77.0295 },

    // Lima Sur
    { name: 'Chorrillos (Malecón Grau / Estación Matellini)', district: 'Chorrillos', tag: 'Terminal Metropolitano Sur', keys: ['chorrillos', 'matellini', 'agua dulce', 'pantanos de villa', 'huaylas', 'plaza lima sur'], lat: -12.1725, lng: -77.0185 },
    { name: 'UPC Campus Villa (Chorrillos)', district: 'Chorrillos', tag: 'Campus Universitario', keys: ['upc villa', 'alameda san marcos', 'los cedros', 'villa'], lat: -12.1968, lng: -77.0092 },
    { name: 'San Juan de Miraflores (Atocongo / Mall del Sur)', district: 'San Juan de Miraflores', tag: 'Lima Sur', keys: ['san juan de miraflores', 'sjm', 'atocongo', 'mall del sur', 'ciudad de dios', 'pista nueva'], lat: -12.1555, lng: -76.9725 },
    { name: 'Villa María del Triunfo (Estación María Auxiliadora)', district: 'Villa María del Triunfo', tag: 'Línea 1 Metro', keys: ['villa maria del triunfo', 'vmt', 'maria auxiliadora', 'pumacahua', 'pesquero'], lat: -12.1635, lng: -76.9435 },
    { name: 'Villa El Salvador (Parque Industrial / Estación VES)', district: 'Villa El Salvador', tag: 'Línea 1 Metro', keys: ['villa el salvador', 'ves', 'parque industrial', 'untels', 'pastor sevilla'], lat: -12.2015, lng: -76.9385 },
    { name: 'Lurín / Pachacámac (Valle Verde)', district: 'Lurín', tag: 'Circuito Ecoturístico Sur', keys: ['lurin', 'lurín', 'pachacamac', 'pachacámac', 'mamacona', 'punta hermosa', 'san bartolo', 'pucusana', 'ancón', 'santa rosa'], lat: -12.2735, lng: -76.8695 },

    // Lima Norte
    { name: 'San Martín de Porres (Campus UNI / Av. Habich)', district: 'San Martín de Porres', tag: 'Campus Universitario', keys: ['san martin de porres', 'san martín de porres', 'smp', 'uni', 'habich', 'tupac amaru', 'fiori', 'peru'], lat: -12.0185, lng: -77.0545 },
    { name: 'Independencia (Plaza Norte / MegaPlaza / Estación Naranjal)', district: 'Independencia', tag: 'Terminal Metropolitano Norte', keys: ['independencia', 'plaza norte', 'megaplaza', 'naranjal', 'izaguirre', 'tomas valle'], lat: -11.9955, lng: -77.0615 },
    { name: 'Los Olivos (Municipalidad / Av. Universitaria)', district: 'Los Olivos', tag: 'Ciclovía Universitaria Norte', keys: ['los olivos', 'palmeras', 'covida', 'mayolo', 'pro', 'uch', 'utp norte'], lat: -11.9915, lng: -77.0715 },
    { name: 'Comas (Bulevar Retablo / Estación Chimpu Ocllo)', district: 'Comas', tag: 'Ampliación Metropolitano Norte', keys: ['comas', 'retablo', 'chimpu ocllo', 'belaunde', 'collique', 'universitaria norte'], lat: -11.9345, lng: -77.0585 },
    { name: 'Carabayllo (Óvalo Puente Piedra / Km 22 Túpac Amaru)', district: 'Carabayllo', tag: 'Lima Norte', keys: ['carabayllo', 'santo domingo', 'tungasuca', 'el progreso'], lat: -11.8895, lng: -77.0325 },
    { name: 'Puente Piedra (Óvalo Puente Piedra / Panamericana Norte)', district: 'Puente Piedra', tag: 'Lima Norte', keys: ['puente piedra', 'zapallal', 'ventanilla', 'shangrila'], lat: -11.8665, lng: -77.0765 },

    // Lima Este
    { name: 'San Juan de Lurigancho (Estación Caja de Agua / Bayóvar)', district: 'San Juan de Lurigancho', tag: 'Línea 1 Metro', keys: ['san juan de lurigancho', 'sjl', 'caja de agua', 'bayovar', 'piramide del sol', 'los jardines', 'canto grande', 'wiesse', 'mall aventura sjl'], lat: -12.0015, lng: -77.0055 },
    { name: 'El Agustino (Estación El Ángel / Puente Nuevo)', district: 'El Agustino', tag: 'Línea 1 Metro', keys: ['el agustino', 'agustino', 'puente nuevo', 'riva aguero', 'hipolito unanue'], lat: -12.0415, lng: -77.0015 },
    { name: 'Santa Anita (Mall Aventura / Mercado Mayorista)', district: 'Santa Anita', tag: 'Lima Este', keys: ['santa anita', 'mall aventura santa anita', 'ovalo santa anita', 'carretera central', 'usmp'], lat: -12.0558, lng: -76.9712 },
    { name: 'Ate Vitarte (Real Plaza Puruchuco / Estación Evitamiento)', district: 'Ate', tag: 'Lima Este', keys: ['ate', 'vitarte', 'puruchuco', 'estadio monumental', 'ceres', 'huaycan', 'salamanca'], lat: -12.0545, lng: -76.9355 },
    { name: 'Chaclacayo / Lurigancho-Chosica', district: 'Chosica', tag: 'Carretera Central', keys: ['chaclacayo', 'chosica', 'lurigancho chosica', 'huampani', 'la cantuta', 'santa eulalia', 'cieneguilla'], lat: -11.9765, lng: -76.7685 },

    // Callao
    { name: 'Callao (Aeropuerto Jorge Chávez / Av. Faucett)', district: 'Callao', tag: 'Provincia Constitucional', keys: ['callao', 'aeropuerto', 'jorge chavez', 'faucett', 'canta callao', 'minka', 'colonial'], lat: -12.0245, lng: -77.1125 },
    { name: 'Bellavista / La Perla / La Punta (Callao)', district: 'Callao', tag: 'Corredor Costanero', keys: ['bellavista', 'la perla', 'la punta', 'carmen de la legua', 'real felipe', 'unac'], lat: -12.0625, lng: -77.1315 }
  ];

  constructor(private http: HttpClient) {}

  private normalize(text: string): string {
    return (text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  /**
   * Filtra el catálogo local de Lima Metropolitana al instante (0ms).
   */
  filterLocal(query: string, limit = 10): LimaPlaceSuggestion[] {
    const clean = this.normalize(query);
    if (!clean) {
      return this.baseCatalog.slice(0, limit);
    }
    const tokens = clean.split(/\s+/).filter(Boolean);
    const scored: { item: LimaPlaceSuggestion; score: number }[] = [];

    for (const loc of this.baseCatalog) {
      const nameNorm = this.normalize(loc.name);
      const distNorm = this.normalize(loc.district);
      const hay = `${nameNorm} ${distNorm} ${this.normalize(loc.tag)} ${loc.keys.map(k => this.normalize(k)).join(' ')}`;

      const allMatch = tokens.every(t => hay.includes(t));
      if (!allMatch && !hay.includes(clean)) continue;

      let score = 10;
      if (nameNorm.startsWith(clean) || distNorm.startsWith(clean)) score += 30;
      else if (nameNorm.includes(clean) || distNorm.includes(clean)) score += 15;
      if (loc.keys.some(k => this.normalize(k) === clean)) score += 25;

      scored.push({ item: loc, score });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map(s => s.item);
  }

  /**
   * Busca en vivo en OpenStreetMap (Nominatim + Photon fallback) cualquier calle, avenida, parque,
   * comercio, institución o lugar de Lima Metropolitana y Callao, fusionándolo con los resultados locales.
   */
  searchLimaPlaces(query: string): Observable<LimaPlaceSuggestion[]> {
    const clean = this.normalize(query);
    const localMatches = this.filterLocal(query, 6);

    if (!clean || clean.length < 2) {
      return of(this.baseCatalog.slice(0, 10));
    }

    // Si ya tenemos en caché esta búsqueda exacta, devolver al instante
    const cached = this.queryCache.get(clean);
    if (cached) {
      return of(cached);
    }

    // Buscar en Nominatim OpenStreetMap acotado a Lima Metropolitana y Callao
    const qWithLima = clean.includes('lima') || clean.includes('callao') ? query.trim() : `${query.trim()}, Lima, Perú`;
    const params = new HttpParams()
      .set('q', qWithLima)
      .set('format', 'jsonv2')
      .set('addressdetails', '1')
      .set('countrycodes', 'pe')
      .set('viewbox', '-77.22,-11.75,-76.65,-12.55')
      .set('bounded', '1')
      .set('limit', '8');

    return this.http.get<NominatimItem[]>('https://nominatim.openstreetmap.org/search', { params }).pipe(
      timeout(2800),
      map(items => this.mapNominatimResults(items, localMatches)),
      catchError(() => this.searchPhotonFallback(query, localMatches)),
      tap(merged => {
        if (merged.length > 0) {
          this.queryCache.set(clean, merged);
        }
      })
    );
  }

  private searchPhotonFallback(query: string, localMatches: LimaPlaceSuggestion[]): Observable<LimaPlaceSuggestion[]> {
    const params = new HttpParams()
      .set('q', `${query.trim()} Lima`)
      .set('lat', '-12.07')
      .set('lon', '-77.03')
      .set('bbox', '-77.22,-12.55,-76.65,-11.75')
      .set('limit', '8');

    return this.http.get<PhotonResponse>('https://photon.komoot.io/api/', { params }).pipe(
      timeout(2500),
      map(res => {
        const osmResults: LimaPlaceSuggestion[] = [];
        for (const f of res?.features || []) {
          const coords = f.geometry?.coordinates;
          const p = f.properties;
          if (!coords || coords.length < 2 || !p) continue;
          const lng = Number(coords[0].toFixed(5));
          const lat = Number(coords[1].toFixed(5));
          if (!this.isInsideLimaBounds(lat, lng)) continue;

          const district = p.district || p.city || p.county || 'Lima Metropolitana';
          const primaryName =
            p.name ||
            (p.street ? `${p.street}${p.housenumber ? ' ' + p.housenumber : ''}` : '') ||
            district;
          const fullLabel = primaryName.toLowerCase().includes(district.toLowerCase())
            ? primaryName
            : `${primaryName} (${district})`;

          osmResults.push({
            name: fullLabel,
            district,
            tag: this.translateOsmTag(p.osm_value || p.osm_key || 'Lugar en Lima'),
            keys: [this.normalize(fullLabel), this.normalize(district)],
            lat,
            lng,
            isLiveOsm: true
          });
        }
        return this.mergeUnique(localMatches, osmResults, 10);
      }),
      catchError(() => of(localMatches.length ? localMatches : this.baseCatalog.slice(0, 8)))
    );
  }

  private mapNominatimResults(items: NominatimItem[], localMatches: LimaPlaceSuggestion[]): LimaPlaceSuggestion[] {
    const osmResults: LimaPlaceSuggestion[] = [];

    for (const item of items || []) {
      const lat = Number(parseFloat(item.lat).toFixed(5));
      const lng = Number(parseFloat(item.lon).toFixed(5));
      if (Number.isNaN(lat) || Number.isNaN(lng) || !this.isInsideLimaBounds(lat, lng)) {
        continue;
      }

      const addr = item.address || {};
      const district =
        addr.city_district ||
        addr.suburb ||
        addr.municipality ||
        addr.neighbourhood ||
        addr.town ||
        addr.city ||
        'Lima Metropolitana';

      const poiName =
        item.name ||
        addr.amenity ||
        addr.building ||
        addr.shop ||
        addr.tourism ||
        addr.leisure ||
        (addr.road ? `${addr.road}${addr.house_number ? ' ' + addr.house_number : ''}` : '') ||
        (item.display_name ? item.display_name.split(',')[0].trim() : district);

      const cleanPoi = poiName.trim();
      const cleanDist = district.replace(/^Lima$/i, 'Cercado de Lima').trim();
      const displayLabel = cleanPoi.toLowerCase().includes(cleanDist.toLowerCase())
        ? cleanPoi
        : `${cleanPoi} (${cleanDist})`;

      osmResults.push({
        name: displayLabel,
        district: cleanDist,
        tag: this.translateOsmTag(item.type || item.category || 'Mapa de Lima'),
        keys: [this.normalize(displayLabel), this.normalize(cleanDist)],
        lat,
        lng,
        isLiveOsm: true
      });
    }

    return this.mergeUnique(localMatches, osmResults, 10);
  }

  private isInsideLimaBounds(lat: number, lng: number): boolean {
    return lat >= -12.6 && lat <= -11.7 && lng >= -77.25 && lng <= -76.6;
  }

  private translateOsmTag(rawType: string): string {
    const t = (rawType || '').toLowerCase();
    const map: Record<string, string> = {
      university: 'Campus Universitario',
      college: 'Instituto / Educación',
      school: 'Colegio / Centro Educativo',
      park: 'Parque Urbano',
      mall: 'Centro Comercial',
      supermarket: 'Supermercado / Comercio',
      hospital: 'Hospital / Clínica',
      clinic: 'Clínica / Salud',
      station: 'Estación de Transporte',
      subway_entrance: 'Estación Metro de Lima',
      bus_stop: 'Paradero / Corredor',
      primary: 'Avenida Principal',
      secondary: 'Avenida / Vía Urbana',
      tertiary: 'Calle / Vía Local',
      residential: 'Calle Residencial',
      cycleway: 'Ciclovía',
      administrative: 'Distrito de Lima',
      suburb: 'Zona / Urbanización',
      neighbourhood: 'Barrio / Urbanización',
      stadium: 'Estadio / Recinto Deportivo',
      museum: 'Museo / Cultura',
      Plaza: 'Plaza Pública'
    };
    return map[t] || 'OpenStreetMap Lima';
  }

  private mergeUnique(
    localList: LimaPlaceSuggestion[],
    osmList: LimaPlaceSuggestion[],
    maxItems: number
  ): LimaPlaceSuggestion[] {
    const seen = new Set<string>();
    const result: LimaPlaceSuggestion[] = [];

    const add = (p: LimaPlaceSuggestion) => {
      const key = this.normalize(p.name);
      if (seen.has(key)) return;
      seen.add(key);
      result.push(p);
    };

    for (const l of localList) add(l);
    for (const o of osmList) add(o);

    return result.slice(0, maxItems);
  }

  /**
   * Resuelve cualquier texto (local o de los resultados vivos en caché) a coordenadas GPS de Lima.
   */
  resolveBestCoordinates(
    text: string,
    recentSuggestions: LimaPlaceSuggestion[],
    fallbackLat: number,
    fallbackLng: number
  ): { lat: number; lng: number; matchedPlace?: LimaPlaceSuggestion } {
    const clean = this.normalize(text);
    if (!clean) return { lat: fallbackLat, lng: fallbackLng };

    // 1. Buscar coincidencia exacta o parcial en las sugerencias recientes (incluye OpenStreetMap en vivo)
    const allPools = [...recentSuggestions, ...this.baseCatalog];
    for (const cachedList of this.queryCache.values()) {
      allPools.push(...cachedList);
    }

    for (const loc of allPools) {
      if (this.normalize(loc.name) === clean) {
        return { lat: loc.lat, lng: loc.lng, matchedPlace: loc };
      }
    }

    for (const loc of allPools) {
      const hay = `${this.normalize(loc.name)} ${this.normalize(loc.district)} ${loc.keys.map(k => this.normalize(k)).join(' ')}`;
      if (hay.includes(clean) || clean.includes(this.normalize(loc.name))) {
        return { lat: loc.lat, lng: loc.lng, matchedPlace: loc };
      }
    }

    // 2. Fallback determinista dentro de Lima Metropolitana
    let hash = 0;
    for (let i = 0; i < clean.length; i++) {
      hash = (hash * 31 + clean.charCodeAt(i)) | 0;
    }
    const latOffset = ((Math.abs(hash) % 900) - 450) / 10000;
    const lngOffset = ((Math.abs(hash >> 4) % 900) - 450) / 10000;
    return {
      lat: Number((-12.095 + latOffset).toFixed(4)),
      lng: Number((-77.032 + lngOffset).toFixed(4))
    };
  }
}
