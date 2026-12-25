import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { UnitMapComponent } from './unit-map.component';

describe('LAB unit map', () => {
  for (const [name, prerequisites] of [
    ['duplicate', [{ NumReq: 1, units: ['FIT1045', 'FIT1053'] }, { NumReq: 1, units: ['FIT1045', 'MAT1830'] }]],
    ['null', [{ NumReq: 1, units: null }]],
    ['blank', [{ NumReq: 1, units: [''] }]],
  ] as const) {
    it(name, async () => {
      TestBed.configureTestingModule({
        imports: [UnitMapComponent, NoopAnimationsModule],
        providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Router, useValue: { url: '/map/fit2004' } }],
      });
      const fixture = TestBed.createComponent(UnitMapComponent);
      fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      http.expectOne((r) => r.url.endsWith('/units/fit2004')).flush({ unitCode: 'fit2004', name: 'x', requisites: { prerequisites } });
      let error: unknown;
      const old = window.onerror;
      window.onerror = (m) => ((error = m), true);
      try {
        http.expectOne((r) => r.url.endsWith('/required-by')).flush([]);
      } catch (e) { error = e; }
      for (let i = 0; i < 10; i++) { fixture.detectChanges(); await new Promise((r) => setTimeout(r, 100)); }
      window.onerror = old;
      const el = fixture.nativeElement as HTMLElement;
      const nodes = Array.from(el.querySelectorAll('g.nodes > g')).map((g) => `${g.textContent?.trim()}@${g.getAttribute('transform')}`);
      const links = el.querySelectorAll('g.link-group').length;
      console.log('LAB ' + name + ' error=' + error + ' links=' + links + ' nodes=' + JSON.stringify(nodes));
      expect(true).toBeTrue();
    });
  }
});
