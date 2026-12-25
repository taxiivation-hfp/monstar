import { IUnit } from '@features/units/unit.schema';

export type DemoSaves = Partial<
  Record<'grades' | 'plans', { version: number; data: object | null }>
>;

type Task = [name: string, weight: number, mark: number | null, outOf: number];

// The marks and the plan of the two mock-ups that #572 and #576 follow. The
// marks are made up. The plan is one that the planner made
const TAKING: { code: string; tasks?: Task[]; guess?: number }[] = [
  {
    code: 'FIT2102',
    tasks: [
      ['Assignment 1', 30, 82, 100],
      ['Assignment 2', 20, 17, 20],
      ['Final exam', 50, null, 100],
    ],
    guess: 70,
  },
  {
    code: 'FIT2100',
    tasks: [
      ['Quizzes', 25, 20, 25],
      ['Assignment', 30, 70, 100],
      ['Final exam', 45, null, 100],
    ],
  },
  { code: 'FIT2107' },
  { code: 'FIT2109' },
];

// prettier-ignore
const FINISHED: [code: string, mark: number][] = [
  ['FIT2094', 81], ['FIT2095', 79], ['FIT2001', 74], ['FIT2014', 66],
  ['FIT1043', 82], ['FIT1050', 77], ['FIT1045', 75], ['FIT1055', 73],
  ['MAT1830', 71], ['MAT1841', 70], ['FIT1047', 68], ['FIT1051', 64],
];

const PLAN = [
  'v=1&y=2027-2&l=24&c=Clayton',
  'd=FIT1045.1047.MAT1830.FIT1050.2115.1049.1062.1061',
  // ~ is a unit that the planner added, as another one needs it
  '2027S1=MTH2141~.FIT2099~.2111~',
  '2027S2=FIT2100.2107.2112.3234~',
  '2028S1=FIT2014.3077.3230~',
  '2028S2=FIT3203.3231.2109.2095',
].join('&');

/** What the demo student has saved before they first sign in. */
export function demoSaves(byCode: Map<string, IUnit>): DemoSaves {
  let id = 0;
  const unit = (code: string) => ({
    id: ++id,
    code,
    name: byCode.get(code.toLowerCase())?.name ?? '',
    level: Number(code[3]),
    creditPoints: 6,
    tasks: [] as object[],
    mark: null as number | null,
    outcome: null,
    guess: null,
  });
  return {
    grades: {
      version: 1,
      data: {
        version: 1,
        units: [
          ...TAKING.map(({ code, tasks = [], guess }) => ({
            ...unit(code),
            tasks: tasks.map(([name, weight, mark, outOf], i) => ({
              id: i + 1,
              name,
              weight,
              mark,
              outOf,
              hurdle: null,
              guess: mark === null ? (guess ?? null) : null,
            })),
          })),
          ...FINISHED.map(([code, mark]) => ({ ...unit(code), mark })),
        ],
        targetWam: 75,
        laterUnits: 8,
        malaysia: false,
      },
    },
    plans: {
      version: 1,
      data: { active: 0, plans: [{ id: 0, name: 'My plan', text: PLAN }] },
    },
  };
}
