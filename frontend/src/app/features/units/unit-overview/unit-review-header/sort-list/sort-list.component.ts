import { Component, computed, input, output, signal } from '@angular/core';

export interface SortOption {
  name: string;
  value: string;
}

/**
 * The review sort options, with the keys and roles of PrimeNG's listbox:
 * one Tab stop, arrows, Home, End and typing move, Enter and Space pick.
 */
@Component({
  selector: 'app-sort-list',
  template: `
    <ul
      role="listbox"
      tabindex="0"
      aria-label="Sort reviews by"
      [attr.aria-activedescendant]="active() < 0 ? null : id(active())"
      (focus)="onFocus()"
      (blur)="active.set(-1)"
      (keydown)="onKey($event)"
    >
      @for (option of options(); track option.value; let i = $index) {
        <li
          role="option"
          [id]="id(i)"
          [attr.aria-selected]="i === selectedIndex()"
          [class.active]="i === active()"
          (mousedown)="active.set(i)"
          (click)="picked.emit(option.value)"
        >
          {{ option.name }}
        </li>
      }
    </ul>
  `,
  styleUrl: './sort-list.component.scss',
})
export class SortListComponent {
  readonly options = input.required<SortOption[]>();
  readonly selected = input('');
  readonly picked = output<string>();

  /** The option the keys are on, -1 while the list has no focus */
  readonly active = signal(-1);
  readonly selectedIndex = computed(() =>
    this.options().findIndex((o) => o.value === this.selected())
  );

  private typed = '';
  private typedAt = 0;

  id(index: number) {
    return `sort-${this.options()[index].value}`;
  }

  onFocus() {
    if (this.active() < 0) this.active.set(Math.max(0, this.selectedIndex()));
  }

  onKey(event: KeyboardEvent) {
    const last = this.options().length - 1;
    const at = this.active();
    const moves: Record<string, number> = {
      ArrowDown: Math.min(at + 1, last),
      ArrowUp: Math.max(at - 1, 0),
      Home: 0,
      End: last,
    };

    if (event.key in moves) this.active.set(moves[event.key]);
    else if (event.key === 'Enter' || event.key === ' ')
      this.picked.emit(this.options()[at].value);
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey)
      this.search(event);
    else return;
    event.preventDefault();
  }

  /** Jumps to the next option that starts with what was typed */
  private search(event: KeyboardEvent) {
    const pause = event.timeStamp - this.typedAt > 500;
    this.typed = (pause ? '' : this.typed) + event.key.toLowerCase();
    this.typedAt = event.timeStamp;

    const count = this.options().length;
    for (let step = 0; step < count; step++) {
      const i = (this.active() + step) % count;
      if (this.options()[i].name.toLowerCase().startsWith(this.typed)) {
        this.active.set(i);
        return;
      }
    }
  }
}
