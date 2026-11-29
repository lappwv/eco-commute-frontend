import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { LeaderboardComponent } from './leaderboard.component';
import { ApiService } from '../../services/api.service';
import { LeaderboardEntry } from '../../models/api.models';

describe('LeaderboardComponent', () => {
  let fixture: ComponentFixture<LeaderboardComponent>;
  let component: LeaderboardComponent;
  let httpMock: HttpTestingController;

  const sampleEntries: LeaderboardEntry[] = [
    {
      userId: 'u1',
      fullName: 'Elena Ríos',
      avatarUrl: 'https://example.com/1.svg',
      district: 'Miraflores',
      totalCo2SavedKg: 14.5,
      currentPoints: 300,
      tripsCount: 8,
      streakDays: 5,
      rank: 1,
    },
    {
      userId: 'u2',
      fullName: 'Carlos Vega',
      avatarUrl: 'https://example.com/2.svg',
      district: 'San Isidro',
      totalCo2SavedKg: 12.0,
      currentPoints: 500,
      tripsCount: 6,
      streakDays: 4,
      rank: 2,
    },
    {
      userId: 'u3',
      fullName: 'Ana Torres',
      avatarUrl: 'https://example.com/3.svg',
      district: 'Miraflores',
      totalCo2SavedKg: 6.25,
      currentPoints: 120,
      tripsCount: 3,
      streakDays: 2,
      rank: 3,
    },
  ];

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [LeaderboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()]
    });
    fixture = TestBed.createComponent(LeaderboardComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.match(() => true).forEach(req => req.flush(null, { status: 0, statusText: 'cleanup' }));
  });

  it('se crea con el distrito "Todos" seleccionado', () => {
    expect(component).toBeTruthy();
    expect(component.selectedDistrict).toBe('ALL');
  });

  it('define las columnas de la tabla de ranking', () => {
    expect(component.displayedColumns).toEqual(['rank', 'user', 'district', 'co2', 'points', 'trips', 'streak']);
  });

  it('renderiza sin lanzar errores', () => {
    expect(() => fixture.detectChanges()).not.toThrow();
  });

  it('agrupa y suma el ranking interdistrital por CO2 y por puntos', () => {
    component.allCitizenEntries = sampleEntries;
    component.entries = sampleEntries;

    component.sortBy = 'co2';
    const byCo2 = component.districtStandings;
    expect(byCo2.length).toBe(2);
    expect(byCo2[0].district).toBe('Miraflores');
    expect(byCo2[0].totalCo2Kg).toBe(20.75);
    expect(byCo2[0].tripsCount).toBe(11);

    component.sortBy = 'points';
    const byPoints = component.districtStandings;
    expect(byPoints[0].district).toBe('San Isidro');
    expect(byPoints[0].totalPoints).toBe(500);
    expect(byPoints[1].district).toBe('Miraflores');
    expect(byPoints[1].totalPoints).toBe(420);
  });

  it('actualiza el listado de distritos activos al cargar el resumen y conserva el total global al filtrar', () => {
    const api = TestBed.inject(ApiService);
    const lbSpy = spyOn(api, 'getLeaderboard').and.callFake((district: string) =>
      of(district === 'San Isidro' ? [sampleEntries[1]] : sampleEntries)
    );
    spyOn(api, 'getDistrictsSummary').and.returnValue(
      of({
        activeDistrictsCount: 2,
        activeDistricts: ['Miraflores', 'San Isidro'],
        totalRankedUsers: 3,
      })
    );

    fixture.detectChanges();

    expect(lbSpy).toHaveBeenCalledWith('ALL', 'co2');
    expect(component.districts).toEqual(['Miraflores', 'San Isidro']);
    expect(component.totalCitizenCount).toBe(3);

    component.selectedDistrict = 'San Isidro';
    component.loadLeaderboard();

    expect(lbSpy).toHaveBeenCalledWith('San Isidro', 'co2');
    expect(component.entries.length).toBe(1);
    expect(component.totalCitizenCount).toBe(3);
  });
});
