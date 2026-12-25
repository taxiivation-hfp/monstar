import { CurveFactory, curveBasis } from 'd3-shape';

type Point = [number, number];

/** Where a route of short straight steps turns, plus its two ends. */
function corners(steps: Point[]): Point[] {
  const cut = (i: number, j: number) => {
    const [a, b, c, d] = [steps[i], steps[i + 1], steps[j], steps[j + 1]];
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
    const [vx, vy] = [d[0] - c[0], d[1] - c[1]];
    const cross = ux * vy - uy * vx;
    if (Math.abs(cross) <= 1e-3 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) {
      return null;
    }
    const t = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / cross;
    return [a[0] + t * ux, a[1] + t * uy] as Point;
  };

  const found = [steps[0]];
  for (let i = 0; i + 2 < steps.length; i++) {
    if (!cut(i, i + 1)) continue;
    // The turn is at point i + 1, or inside the step after it
    const inside = i + 3 < steps.length && cut(i + 1, i + 2);
    const corner = inside ? cut(i, i + 2) : steps[i + 1];
    if (corner) found.push(corner);
    if (inside) i++;
  }
  return [...found, steps[steps.length - 1]];
}

/**
 * `curveBasis` for ngx-graph 13, which cuts each route into 48 straight steps
 * before it draws it. That leaves nothing to curve, so find the corners first.
 */
export const routeCurve: CurveFactory = (context) => {
  const basis = curveBasis(context);
  let steps: Point[] = [];
  return {
    areaStart: () => basis.areaStart(),
    areaEnd: () => basis.areaEnd(),
    lineStart: () => {
      steps = [];
      basis.lineStart();
    },
    point: (x, y) => steps.push([x, y]),
    lineEnd: () => {
      if (steps.length) corners(steps).forEach(([x, y]) => basis.point(x, y));
      basis.lineEnd();
    },
  };
};
