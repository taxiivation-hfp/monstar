import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { FaqComponent } from './faq.component';

describe('FaqComponent', () => {
  it('makes every question a heading that opens its answer', () => {
    TestBed.configureTestingModule({
      imports: [FaqComponent, NoopAnimationsModule],
    });
    const fixture = TestBed.createComponent(FaqComponent);
    fixture.detectChanges();

    const headings = [
      ...fixture.nativeElement.querySelectorAll('[role="heading"]'),
    ] as HTMLElement[];
    expect(headings.length).toBe(4);
    for (const heading of headings) {
      const button = heading.querySelector<HTMLElement>('[role="button"]')!;
      button.click();
      fixture.detectChanges();
      expect(button.getAttribute('aria-expanded')).toBe('true');
    }
  });
});
