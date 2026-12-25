import {
  EMPTY_RECORD,
  finalResult,
  GradeRecord,
  parseRecord,
  RecordTask,
  RecordUnit,
  splitUnits,
  unitNeeds,
  wamNeed,
  whatIfResult,
} from './grade-record';

const task = (change: Partial<RecordTask> = {}): RecordTask => ({
  id: 1,
  name: 'Task',
  weight: 100,
  mark: null,
  outOf: 100,
  hurdle: null,
  guess: null,
  ...change,
});

const unit = (change: Partial<RecordUnit> = {}): RecordUnit => ({
  id: 1,
  code: 'FIT2004',
  name: 'Algorithms and data structures',
  level: 2,
  creditPoints: 6,
  tasks: [],
  mark: null,
  outcome: null,
  guess: null,
  ...change,
});

const record = (change: Partial<GradeRecord>): GradeRecord => ({
  ...EMPTY_RECORD,
  ...change,
});

/** The needs as text: a per cent, 'certain' or 'impossible'. */
const needs = (tasks: RecordTask[]) =>
  Object.fromEntries(
    unitNeeds(tasks)!.rows.map(({ grade, need }) => [
      grade,
      need.status === 'needed' ? need.average.ceil(1) : need.status,
    ])
  );

describe('unit results', () => {
  it('prefers an outcome, then the released mark, then the tasks', () => {
    const tasks = [task({ mark: 90 })];
    expect(finalResult(unit({ tasks }))).toEqual({ mark: 90, grade: 'HD' });
    expect(finalResult(unit({ tasks, mark: 71 }))).toEqual({
      mark: 71,
      grade: 'D',
    });
    expect(finalResult(unit({ tasks, mark: 71, outcome: 'NH' }))).toEqual({
      mark: 45,
      grade: 'NH',
    });
    expect(finalResult(unit({ mark: 71, outcome: 'SFR' }))).toBe('uncounted');
    expect(finalResult(unit())).toBeNull();
  });

  it('uses the unit what-if until the tasks can give one', () => {
    const tasks = [task({ weight: 50, mark: 80 }), task({ id: 2, weight: 50 })];
    expect(whatIfResult(unit({ tasks, guess: 65 }))?.mark).toBe(65);
    tasks[1].guess = 60;
    expect(whatIfResult(unit({ tasks, guess: 65 }))?.mark).toBe(70);
  });

  it('takes an open pass or fail hurdle as met in a what-if only', () => {
    const tasks = [
      task({ mark: 80 }),
      task({ id: 2, weight: 0, outOf: 1, hurdle: 100 }),
    ];
    expect(finalResult(unit({ tasks }))).toBeNull();
    expect(whatIfResult(unit({ tasks }))?.mark).toBe(80);
  });

  it('leaves uncounted units out and keeps open ones apart', () => {
    const { done, open, guessed } = splitUnits([
      unit({ mark: 70 }),
      unit({ outcome: 'CREDIT' }),
      unit({ outcome: 'WN' }),
      unit({ guess: 85 }),
      unit(),
    ]);
    expect(done.map((u) => u.result.mark)).toEqual([70, 0]);
    expect(open.length).toBe(2);
    expect(guessed.map((u) => u.result.mark)).toEqual([85]);
  });
});

describe('unitNeeds', () => {
  const half = task({ weight: 50, mark: 70 });

  it('names the one task left', () => {
    const final = task({ id: 2, weight: 50 });
    expect(unitNeeds([half, final])?.task).toBe(final);
    // 35 banked: 14.5, 24.5, 34.5 and 44.5 more from 50
    expect(needs([half, final])).toEqual({ P: 29, C: 49, D: 69, HD: 89 });
  });

  it('keeps the answer still while the last slider moves', () => {
    const before = needs([half, task({ id: 2, weight: 50 })]);
    const during = needs([half, task({ id: 2, weight: 50, guess: 12 })]);
    expect(during).toEqual(before);
  });

  it('counts a what-if on another task as its mark', () => {
    const quiz = task({ id: 2, weight: 20, guess: 100 });
    const final = task({ id: 3, weight: 30 });
    expect(unitNeeds([half, quiz, final])?.task).toBe(final);
    expect(needs([half, quiz, final])['D']).toBe(48.4);
  });

  it('answers for all that is left when weight is not listed yet', () => {
    const result = unitNeeds([half]);
    expect(result?.task).toBeNull();
    expect(needs([half])['D']).toBe(69);
  });

  it('names open pass or fail hurdles next to the answer', () => {
    const hurdle = task({ id: 2, weight: 0, outOf: 1, hurdle: 100 });
    const final = task({ id: 3, weight: 50 });
    const result = unitNeeds([half, hurdle, final]);
    expect(result?.hurdles).toEqual([hurdle]);
    expect(result?.task).toBe(final);
    expect(needs([half, hurdle, final])['D']).toBe(69);
  });

  it('has nothing to say with no tasks, all marked, or too much weight', () => {
    expect(unitNeeds([])).toBeNull();
    expect(unitNeeds([task({ mark: 60 })])).toBeNull();
    expect(unitNeeds([task(), task({ id: 2, weight: 1 })])).toBeNull();
  });
});

describe('wamNeed', () => {
  it('covers open units and later ones', () => {
    const units = [unit({ mark: 70 }), unit()];
    expect(wamNeed(record({ units, targetWam: 75, laterUnits: 1 }))).toEqual(
      jasmine.objectContaining({ status: 'needed', over: 2 })
    );
  });

  it('ignores what-ifs, so the answer stays put', () => {
    const at = (guess: number | null) => {
      const need = wamNeed(
        record({ units: [unit({ mark: 70 }), unit({ guess })], targetWam: 75 })
      );
      return need?.status === 'needed' && need.average.ceil(1);
    };
    expect(at(null)).toBe(80);
    expect(at(30)).toBe(80);
  });

  it('is null with nothing to come', () => {
    expect(wamNeed(record({ units: [unit({ mark: 70 })] }))).toBeNull();
  });
});

describe('parseRecord', () => {
  const full = record({
    units: [
      unit({ id: 1, tasks: [task({ mark: 7.5, outOf: 10, weight: 12.5 })] }),
      unit({ id: 2, outcome: 'NH', guess: 60 }),
    ],
    targetWam: 72.5,
    laterUnits: 4,
    malaysia: true,
  });

  it('reads back what was exported', () => {
    expect(parseRecord(JSON.stringify(full))).toEqual(full);
  });

  it('refuses anything else', () => {
    const [first] = full.units;
    const broken: unknown[] = [
      null,
      [],
      {},
      { ...full, version: 2 },
      { ...full, units: {} },
      { ...full, units: [null] },
      { ...full, targetWam: '70' },
      { ...full, units: [{ ...first, mark: 101 }] },
      { ...full, units: [{ ...first, outcome: 'XX' }] },
      { ...full, units: [{ ...first, name: 5 }] },
      { ...full, units: [{ ...first, tasks: [task({ outOf: 0 })] }] },
      {
        ...full,
        units: [{ ...first, tasks: [task({ mark: 11, outOf: 10 })] }],
      },
      { ...full, units: [{ ...first, tasks: [task({ weight: -1 })] }] },
    ];
    for (const value of broken) {
      expect(() => parseRecord(JSON.stringify(value)))
        .withContext(JSON.stringify(value))
        .toThrow();
    }
    expect(() => parseRecord('not json')).toThrow();
  });

  it('drops fields it does not know and hands out fresh ids', () => {
    const odd = {
      ...full,
      extra: 1,
      units: full.units.map((u) => ({ ...u, id: 9, extra: 1 })),
    };
    expect(parseRecord(JSON.stringify(odd))).toEqual(full);
  });
});
