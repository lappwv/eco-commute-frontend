import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { RoutesPlannerComponent } from './routes-planner.component';

describe('RoutesPlannerComponent', () => {
  let fixture: ComponentFixture<RoutesPlannerComponent>;
  let component: RoutesPlannerComponent;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RoutesPlannerComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()]
    });
    fixture = TestBed.createComponent(RoutesPlannerComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.match(() => true).forEach(req => req.flush(null, { status: 0, statusText: 'cleanup' }));
  });

  it('se crea con el primer corredor rapido activo', () => {
    expect(component).toBeTruthy();
    expect(component.activePresetIndex).toBe(0);
  });

  it('applyPreset actualiza el origen y destino seleccionados', () => {
    component.applyPreset(component.presets[2], 2);
    expect(component.activePresetIndex).toBe(2);
    expect(component.originName).toBe(component.presets[2].originName);
  });

  it('selectOriginPlace y selectDestPlace resuelven coordenadas reales de Lima', () => {
    component.selectOriginPlace('Surco');
    component.selectDestPlace('San Borja');
    expect(component.originLat).toBeCloseTo(-12.1288, 2);
    expect(component.destLat).toBeCloseTo(-12.0885, 2);
  });

  it('swapOriginAndDest invierte el punto de partida y el destino', () => {
    const oldOrigin = component.originName;
    const oldDest = component.destName;
    component.swapOriginAndDest();
    expect(component.originName).toBe(oldDest);
    expect(component.destName).toBe(oldOrigin);
  });

  it('clearOrigin limpia el campo de partida y restaura las sugerencias de Lima', () => {
    component.clearOrigin();
    expect(component.originName).toBe('');
    expect(component.originSuggestions.length).toBeGreaterThan(0);
  });

  it('renderiza sin lanzar errores', () => {
    expect(() => fixture.detectChanges()).not.toThrow();
  });
});
