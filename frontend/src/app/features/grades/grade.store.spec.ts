import { TestBed } from '@angular/core/testing';
import { EMPTY_RECORD } from './grade-record';
import { GradeStore } from './grade.store';

const KEY = 'gradeRecord';
const FIT2004 = {
  code: 'FIT2004',
  name: 'Algorithms',
  level: 2,
  creditPoints: 6,
};

/** A store as a fresh page load would make it. */
function load(): GradeStore {
  TestBed.resetTestingModule();
  return TestBed.inject(GradeStore);
}

describe('GradeStore', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('survives a reload', () => {
    const store = load();
    store.addUnit(FIT2004);
    store.updateUnit({ ...store.record().units[0], mark: 83 });
    store.update({ targetWam: 80 });

    const again = load().record();
    expect(again).toEqual(store.record());
    expect(again.units[0].mark).toBe(83);
    expect(again.targetWam).toBe(80);
  });

  it('puts the newest unit first, with its own id', () => {
    const store = load();
    const first = store.addUnit(FIT2004);
    const second = store.addUnit(FIT2004);
    expect(second).not.toBe(first);
    expect(store.record().units.map((u) => u.id)).toEqual([second, first]);
  });

  it('undoes a removal and a clear, but not past the next edit', () => {
    const store = load();
    const id = store.addUnit(FIT2004);
    store.removeUnit(id);
    expect(store.record().units).toEqual([]);
    store.undo();
    expect(store.record().units.length).toBe(1);
    expect(store.canUndo()).toBeFalse();

    store.clear();
    expect(store.record()).toEqual(EMPTY_RECORD);
    store.addUnit(FIT2004);
    expect(store.canUndo()).toBeFalse();
  });

  it('starts empty on a record it cannot read, and keeps a copy of it', () => {
    localStorage.setItem(KEY, '{"version":9}');
    expect(load().record()).toEqual(EMPTY_RECORD);
    expect(localStorage.getItem('gradeRecord.unreadable')).toBe(
      '{"version":9}'
    );
  });

  it('says so when the browser will not save', () => {
    const store = load();
    const setItem = spyOn(Storage.prototype, 'setItem').and.throwError('full');
    store.addUnit(FIT2004);
    expect(store.saved()).toBeFalse();
    expect(store.record().units.length).toBe(1);

    setItem.and.callThrough();
    store.update({ targetWam: 60 });
    expect(store.saved()).toBeTrue();
  });

  it('takes the record another tab saved', () => {
    const store = load();
    localStorage.setItem(
      KEY,
      JSON.stringify({ ...EMPTY_RECORD, targetWam: 91 })
    );
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(store.record().targetWam).toBe(91);
  });
});
