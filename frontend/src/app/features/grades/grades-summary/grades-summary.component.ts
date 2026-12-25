import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { gpa, wam } from '../grade-math';
import { splitUnits } from '../grade-record';
import { GradeStore } from '../grade.store';

/** The WAM and GPA on this device, for the student's own profile only. */
@Component({
  selector: 'app-grades-summary',
  standalone: true,
  imports: [DecimalPipe, RouterLink],
  template: `
    <a routerLink="/grades">
      <i class="pi pi-calculator" aria-hidden="true"></i>
      @if (wam() !== null) {
        <span
          >WAM <b>{{ wam() | number: '1.3-3' }}</b></span
        >
        <span
          >{{ malaysia() ? 'CGPA' : 'GPA' }}
          <b>{{ gpa() | number: '1.3-3' }}</b></span
        >
        <i
          class="pi pi-lock"
          role="img"
          title="Only you see this"
          aria-label="Only you see this"
        ></i>
      } @else {
        <span>Grade Calculator</span>
      }
    </a>
  `,
  styleUrl: './grades-summary.component.scss',
})
export class GradesSummaryComponent {
  private readonly record = inject(GradeStore).record;
  private readonly done = computed(() => splitUnits(this.record().units).done);

  protected readonly malaysia = computed(() => this.record().malaysia);
  protected readonly wam = computed(() => wam(this.done()));
  protected readonly gpa = computed(() =>
    gpa(this.done(), this.malaysia() ? 'cgpa' : 'gpa')
  );
}
