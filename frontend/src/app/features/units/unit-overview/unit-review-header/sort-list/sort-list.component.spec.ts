import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SortListComponent } from './sort-list.component';

describe('SortListComponent', () => {
  let fixture: ComponentFixture<SortListComponent>;
  let list: HTMLElement;
  let picked: string[];

  const options = ['Recent', 'Oldest', 'Lowest Rating', 'Most Likes'].map(
    (name) => ({ name, value: name.toLowerCase().replace(' ', '-') })
  );
  const press = (...keys: string[]) => {
    const events = keys.map(
      (key) => new KeyboardEvent('keydown', { key, cancelable: true })
    );
    events.forEach((event) => list.dispatchEvent(event));
    fixture.detectChanges();
    return events[events.length - 1];
  };
  const focus = () => {
    list.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
  };
  const active = () =>
    list
      .querySelector(`#${list.getAttribute('aria-activedescendant')}`)
      ?.textContent?.trim();

  beforeEach(() => {
    fixture = TestBed.createComponent(SortListComponent);
    fixture.componentRef.setInput('options', options);
    picked = [];
    fixture.componentInstance.picked.subscribe((value) => picked.push(value));
    fixture.detectChanges();
    list = fixture.nativeElement.querySelector('[role=listbox]');
  });

  it('is one tab stop', () => {
    const stops = fixture.nativeElement.querySelectorAll('[tabindex], button');
    expect([...stops]).toEqual([list]);
    expect(list.tabIndex).toBe(0);
  });

  it('tells screen readers which option is selected', () => {
    const selected = () =>
      [...list.querySelectorAll('[role=option]')].map((option) =>
        option.getAttribute('aria-selected')
      );
    expect(selected()).toEqual(['false', 'false', 'false', 'false']);

    fixture.componentRef.setInput('selected', 'oldest');
    fixture.detectChanges();
    expect(selected()).toEqual(['false', 'true', 'false', 'false']);
  });

  it('starts on the selected option, or else the first', () => {
    expect(list.hasAttribute('aria-activedescendant')).toBeFalse();
    focus();
    expect(active()).toBe('Recent');

    list.dispatchEvent(new Event('blur'));
    fixture.componentRef.setInput('selected', 'lowest-rating');
    fixture.detectChanges();
    focus();
    expect(active()).toBe('Lowest Rating');
  });

  it('moves with the arrows and stops at both ends', () => {
    focus();
    press('ArrowDown');
    expect(active()).toBe('Oldest');
    press('ArrowUp', 'ArrowUp');
    expect(active()).toBe('Recent');
    press('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
    expect(active()).toBe('Most Likes');
    expect(picked).toEqual([]);
  });

  it('jumps with Home and End', () => {
    focus();
    expect(press('End').defaultPrevented).toBeTrue();
    expect(active()).toBe('Most Likes');
    press('Home');
    expect(active()).toBe('Recent');
  });

  it('jumps to an option by typing its name', () => {
    focus();
    press('l', 'o');
    expect(active()).toBe('Lowest Rating');
  });

  it('picks with Enter, Space and a click', () => {
    focus();
    press('ArrowDown', 'Enter');
    press('ArrowDown', ' ');
    list.querySelector<HTMLElement>('[role=option]')!.click();
    expect(picked).toEqual(['oldest', 'lowest-rating', 'recent']);
  });

  it('leaves Tab and shortcuts alone', () => {
    focus();
    expect(press('Tab').defaultPrevented).toBeFalse();
    expect(press('Escape').defaultPrevented).toBeFalse();
  });
});
