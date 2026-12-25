import { computed, Injectable, signal } from '@angular/core';
import {
  EMPTY_RECORD,
  GradeRecord,
  nextId,
  parseRecord,
  RecordUnit,
} from './grade-record';

const KEY = 'gradeRecord';
// Where a record this version cannot read is kept, so nothing is lost
const UNREADABLE_KEY = 'gradeRecord.unreadable';

/**
 * The student's grades. They live in this browser's local storage and are
 * never sent anywhere.
 */
@Injectable({ providedIn: 'root' })
export class GradeStore {
  private readonly state = signal(this.read());
  readonly record = this.state.asReadonly();

  /** False when the browser refused to save, such as with storage blocked. */
  readonly saved = signal(true);

  private readonly before = signal<GradeRecord | null>(null);
  readonly canUndo = computed(() => this.before() !== null);

  constructor() {
    // Another tab saved: take its record, or this tab would overwrite it
    window.addEventListener('storage', (event) => {
      if (event.key === KEY || event.key === null) {
        this.before.set(null);
        this.state.set(this.read());
      }
    });
  }

  update(change: Partial<GradeRecord>) {
    this.before.set(null);
    this.save({ ...this.state(), ...change });
  }

  addUnit(unit: Pick<RecordUnit, 'code' | 'name' | 'level' | 'creditPoints'>) {
    const { units } = this.state();
    const id = nextId(units);
    const added: RecordUnit = {
      ...unit,
      id,
      tasks: [],
      mark: null,
      outcome: null,
      guess: null,
    };
    this.update({ units: [added, ...units] });
    return id;
  }

  updateUnit(unit: RecordUnit) {
    this.update({
      units: this.state().units.map((old) => (old.id === unit.id ? unit : old)),
    });
  }

  removeUnit(id: number) {
    this.replace({
      ...this.state(),
      units: this.state().units.filter((unit) => unit.id !== id),
    });
  }

  /** Swaps the whole record. `undo` brings the old one back. */
  replace(record: GradeRecord) {
    const old = this.state();
    this.save(record);
    this.before.set(old);
  }

  undo() {
    const old = this.before();
    if (old) this.update(old);
  }

  clear() {
    this.replace(EMPTY_RECORD);
  }

  private save(record: GradeRecord) {
    this.state.set(record);
    this.saved.set(this.write(KEY, JSON.stringify(record)));
  }

  private write(key: string, value: string): boolean {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  private read(): GradeRecord {
    let json: string | null = null;
    try {
      json = localStorage.getItem(KEY);
      return json ? parseRecord(json) : EMPTY_RECORD;
    } catch {
      if (json) this.write(UNREADABLE_KEY, json);
      return EMPTY_RECORD;
    }
  }
}
