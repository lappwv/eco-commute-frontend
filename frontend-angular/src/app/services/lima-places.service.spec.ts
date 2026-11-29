import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LimaPlacesService } from './lima-places.service';

describe('LimaPlacesService', () => {
  let service: LimaPlacesService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LimaPlacesService],
    });
    service = TestBed.inject(LimaPlacesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('filtra el catálogo local ignorando tildes y mayúsculas', () => {
    const results = service.filterLocal('jesus maria');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].district).toBe('Jesús María');
  });

  it('devuelve el catálogo base acotado cuando la consulta es muy corta (< 2 caracteres)', () => {
    let emittedLength = 0;
    service.searchLimaPlaces('a').subscribe(res => (emittedLength = res.length));
    expect(emittedLength).toBe(10);
  });

  it('mapea resultados de Nominatim dentro de Lima, traduce el tag plaza y cachea la consulta', () => {
    let firstResults: any[] = [];
    service.searchLimaPlaces('Plaza Mayor').subscribe(res => (firstResults = res));

    const req = httpMock.expectOne(r => r.url.includes('nominatim.openstreetmap.org/search'));
    req.flush([
      {
        display_name: 'Plaza Mayor, Cercado de Lima, Perú',
        lat: '-12.0464',
        lon: '-77.0428',
        name: 'Plaza de Armas',
        type: 'plaza',
        address: { city: 'Lima' },
      },
      {
        // Fuera de los límites de Lima Metropolitana: debe filtrarse
        display_name: 'Plaza de Armas, Cusco, Perú',
        lat: '-13.5167',
        lon: '-71.9788',
        name: 'Plaza Cusco',
        type: 'plaza',
        address: { city: 'Cusco' },
      },
    ]);

    const osmItem = firstResults.find(r => r.isLiveOsm);
    expect(osmItem).toBeTruthy();
    expect(osmItem.tag).toBe('Plaza Pública');
    expect(osmItem.district).toBe('Cercado de Lima');
    expect(firstResults.some(r => r.name.includes('Cusco'))).toBeFalse();

    // Segunda consulta igual debe servirse desde caché sin disparar otra petición HTTP
    let cachedResults: any[] = [];
    service.searchLimaPlaces('plaza mayor').subscribe(res => (cachedResults = res));
    expect(cachedResults.length).toBe(firstResults.length);
  });

  it('usa Photon como respaldo cuando Nominatim falla', () => {
    let results: any[] = [];
    service.searchLimaPlaces('Calle Las Begonias').subscribe(res => (results = res));

    const nomReq = httpMock.expectOne(r => r.url.includes('nominatim.openstreetmap.org/search'));
    nomReq.error(new ProgressEvent('network'));

    const photonReq = httpMock.expectOne(r => r.url.includes('photon.komoot.io/api/'));
    photonReq.flush({
      features: [
        {
          geometry: { coordinates: [-77.0285, -12.0965] },
          properties: { name: 'Calle Las Begonias', district: 'San Isidro', osm_value: 'cycleway' },
        },
      ],
    });

    const osmItem = results.find(r => r.isLiveOsm);
    expect(osmItem).toBeTruthy();
    expect(osmItem.tag).toBe('Ciclovía');
    expect(osmItem.district).toBe('San Isidro');
  });

  it('vuelve al catálogo local si Nominatim y Photon fallan', () => {
    let results: any[] = [];
    service.searchLimaPlaces('Miraflores').subscribe(res => (results = res));

    httpMock.expectOne(r => r.url.includes('nominatim.openstreetmap.org')).error(new ProgressEvent('err'));
    httpMock.expectOne(r => r.url.includes('photon.komoot.io')).error(new ProgressEvent('err'));

    expect(results.length).toBeGreaterThan(0);
    expect(results.some(r => r.district === 'Miraflores')).toBeTrue();
  });

  it('resuelve coordenadas exactas, parciales y fallback determinista dentro de Lima', () => {
    const exact = service.resolveBestCoordinates('Miraflores (Parque Kennedy)', [], 0, 0);
    expect(exact.matchedPlace?.district).toBe('Miraflores');
    expect(exact.lat).toBeCloseTo(-12.1215, 4);

    const fallbackA = service.resolveBestCoordinates('Lugar Inventado XYZ 123', [], -12.1, -77.0);
    const fallbackB = service.resolveBestCoordinates('Lugar Inventado XYZ 123', [], -12.1, -77.0);
    expect(fallbackA).toEqual(fallbackB);
    expect(fallbackA.matchedPlace).toBeUndefined();
    expect(fallbackA.lat).toBeGreaterThan(-12.2);
    expect(fallbackA.lat).toBeLessThan(-12.0);
  });
});
