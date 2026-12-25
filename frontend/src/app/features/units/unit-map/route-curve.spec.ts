import { curveBasis, line } from 'd3-shape';
import { routeCurve } from './route-curve';

type Point = [number, number];

/** The 48 even steps ngx-graph 13 makes of a route */
function steps(route: Point[]): Point[] {
  const lengths = route
    .slice(1)
    .map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  return Array.from({ length: 48 }, (_, k) => {
    let left = (k / 47) * total;
    let s = 0;
    while (s < lengths.length - 1 && left > lengths[s]) left -= lengths[s++];
    const t = Math.min(1, left / lengths[s]);
    const [a, b] = [route[s], route[s + 1]];
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  });
}

const numbers = (path: string | null) =>
  (path ?? '').match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);

describe('routeCurve', () => {
  const routes: Record<string, Point[]> = {
    straight: [
      [0, 0],
      [100, 40],
    ],
    'one turn': [
      [0, 0],
      [31, 7],
      [120, 90],
    ],
    'turns both ways': [
      [0, 0],
      [40, 30],
      [90, 30],
      [160, -50],
    ],
    'turn on a step': [
      [0, 0],
      [47, 0],
      [47, 47],
    ],
  };

  for (const [name, route] of Object.entries(routes)) {
    it(`draws the same curve as the plain route: ${name}`, () => {
      const plain = numbers(line().curve(curveBasis)(route));
      const cut = numbers(line().curve(routeCurve)(steps(route)));
      expect(cut.length).toBe(plain.length);
      cut.forEach((n, i) => expect(n).toBeCloseTo(plain[i], 1));
    });
  }

  it('draws a route without length', () => {
    const still = Array.from({ length: 48 }, (): Point => [5, 5]);
    expect(line().curve(routeCurve)(still)).not.toContain('NaN');
  });
});
