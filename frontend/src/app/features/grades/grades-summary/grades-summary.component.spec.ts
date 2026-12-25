import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GradeStore } from '../grade.store';
import { GradesSummaryComponent } from './grades-summary.component';

describe('GradesSummaryComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [GradesSummaryComponent],
      providers: [provideRouter([])],
    });
  });
  afterEach(() => localStorage.clear());

  function render() {
    const fixture = TestBed.createComponent(GradesSummaryComponent);
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector('a')!;
    return {
      href: link.getAttribute('href'),
      text: link.textContent!.replace(/\s+/g, ' ').trim(),
    };
  }

  it('links to an empty calculator', () => {
    expect(render()).toEqual({ href: '/grades', text: 'Grade Calculator' });
  });

  it('shows the scores this device holds, without the what-ifs', () => {
    const store = TestBed.inject(GradeStore);
    const unit = { code: 'FIT2004', name: '', level: 2, creditPoints: 6 };
    store.addUnit(unit);
    store.updateUnit({ ...store.record().units[0], guess: 95 });
    store.addUnit(unit);
    store.updateUnit({ ...store.record().units[0], mark: 71 });
    expect(render().text).toBe('WAM 71.000 GPA 3.000');
  });
});
