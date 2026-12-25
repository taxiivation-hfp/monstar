import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { GetUnitService } from '@features/units/get-unit.service';
import { IUnit } from '@features/units/unit.schema';
import { of, throwError } from 'rxjs';
import { GradesComponent } from './grades.component';

describe('GradesComponent', () => {
  let fixture: ComponentFixture<GradesComponent>;
  let page: HTMLElement;
  let units: jasmine.SpyObj<GetUnitService>;

  const find = <T extends HTMLElement = HTMLInputElement>(selector: string) =>
    page.querySelector<T>(selector)!;
  const text = (selector: string) =>
    find(selector).textContent!.replace(/\s+/g, ' ').trim();

  function enter(selector: string, value: string, event = 'change') {
    const input = find(selector);
    input.value = value;
    input.dispatchEvent(new Event(event));
    fixture.detectChanges();
  }

  /** Types in the unit search and presses Enter on the first match. */
  async function add(code: string) {
    enter('[role="combobox"]', code, 'input');
    await new Promise((done) => setTimeout(done, 250));
    fixture.detectChanges();
    find('[role="combobox"]').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter' })
    );
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.clear();
    units = jasmine.createSpyObj('GetUnitService', ['getUnitsFiltered']);
    units.getUnitsFiltered.and.callFake(({ search }) =>
      of({
        total: 1,
        units: [
          {
            unitCode: search.toLowerCase(),
            name: 'A unit',
            level: Number(search[3]),
            creditPoints: 6,
          },
        ] as IUnit[],
      })
    );
    TestBed.configureTestingModule({
      imports: [GradesComponent],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: GetUnitService, useValue: units },
      ],
    });
    fixture = TestBed.createComponent(GradesComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('counts a level 1 unit half', async () => {
    await add('FIT1045');
    enter('[aria-label="Final mark, FIT1045"]', '60');
    await add('FIT2004');
    enter('[aria-label="Final mark, FIT2004"]', '90');
    expect(text('.wam dd')).toBe('80.000');
    expect(text('.gpa dd')).toBe('3.000');
  });

  it('moves the WAM at once when a what-if slider moves', async () => {
    await add('FIT2004');
    enter('[aria-label="Final mark, FIT2004"]', '70');
    await add('FIT3155');
    enter('[aria-label="What if, FIT3155"]', '90', 'input');
    expect(text('.wam dd')).toBe('70.000 80.000');
    enter('[aria-label="What if, FIT3155"]', '50', 'input');
    expect(text('.wam dd')).toBe('70.000 60.000');
  });

  it('shows what the final needs, and finishes the unit with that mark', async () => {
    await add('FIT2004');
    const addTask = () => {
      find('.add').click();
      fixture.detectChanges();
    };
    addTask();
    enter('[aria-label="Weight, per cent"]', '50');
    enter('[aria-label="Mark"]', '70');
    addTask();
    expect(text('.needs ol')).toBe('HD 89% D 69% C 49% P 29%');

    enter('.task:nth-child(2) [aria-label="Mark"]', '69');
    expect(text('.badge')).toBe('D');
    expect(text('.wam dd')).toBe('70.000');
  });

  it('holds a mark inside its limits', async () => {
    await add('FIT2004');
    enter('[aria-label="Final mark, FIT2004"]', '700');
    expect(find('[aria-label="Final mark, FIT2004"]').value).toBe('100');
    expect(text('.wam dd')).toBe('100.000');
  });

  it('adds a typed code when the unit search is down', async () => {
    units.getUnitsFiltered.and.returnValue(throwError(() => new Error('down')));
    await add('fit1008');
    expect(text('.code')).toContain('FIT1008');
    expect(text('.code')).toContain('½');
  });

  it('solves for the target WAM', async () => {
    await add('FIT2004');
    enter('[aria-label="Final mark, FIT2004"]', '70');
    enter('.later input', '1');
    enter('.goal input', '75');
    expect(text('.answer')).toBe('80 average over 1 unit to come');
    enter('.goal input', '90');
    expect(text('.answer')).toBe('Out of reach. 85 at most');
  });
});
