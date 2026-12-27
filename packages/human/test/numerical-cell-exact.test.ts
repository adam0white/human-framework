import { expect, it } from 'vitest';
import {
  evaluateCell,
  FLOOR_CELL_ERROR,
  integrateCell,
  required,
  sampledPath,
  validateNumbers,
} from '../src/body/span.ts';

it('reports every nested nonfinite number after a successful validation of the same object', () => {
  const input = { state: { cells: [{ coefficients: [1, 2, 3] }], next: 12 } };
  expect(validateNumbers(input)).toEqual([]);
  required(input.state.cells[0]).coefficients[1] = Number.NaN;
  input.state.next = Infinity;
  expect(validateNumbers(input, 'body').map((issue) => issue.path)).toEqual([
    'body.state.cells.0.coefficients.1',
    'body.state.next',
  ]);
});

it('preserves a coupled cell, its error estimate and next width exactly', () => {
  const cell = integrateCell(7000, [0.73, 0.24], 8192, (t, y) => [
    -required(y[0]) * 0.02 + required(y[1]) * 0.03,
    0.04 - required(y[1]) * 0.07 + t / 1e8,
  ]);
  expect(cell).toEqual({
    to: 15192,
    cells: [
      {
        originMs: 7000,
        leftOffsetMinutes: 0,
        rightOffsetMinutes: 0.13653333333333334,
        coefficients: [
          0.73, -0.0010103466666666668, 0.000007886223498822887, -2.027155969320423e-8, 4.486658440328029e-11,
        ],
        estimatedError: 1.358676134562605e-14,
      },
      {
        originMs: 7000,
        leftOffsetMinutes: 0,
        rightOffsetMinutes: 0.13653333333333334,
        coefficients: [
          0.24, 0.0031771306666666665, -0.000009590042932482373, 3.055131360459503e-8, -7.257314299143522e-11,
        ],
        estimatedError: 1.358676134562605e-14,
      },
    ],
    values: [0.728997519330139, 0.24316757110247464],
    nextWidth: 16384,
    calls: 7,
    error: 1.358676134562605e-14,
  });
});

it('checks midpoint residuals on the represented clocks and charges all attempted fits', () => {
  for (const [from, width] of [
    [5, 137],
    [2 ** 52, 111],
  ] as const) {
    const linear = (at: number) => (at - from) / width;
    let fits = 0,
      reads = 0;
    const path = sampledPath(
      from,
      from + width,
      (at) => {
        reads++;
        return linear(at);
      },
      0,
      undefined,
      undefined,
      1e-12,
      () => fits++,
    );
    expect(fits).toBe(2 * path.length - 1);
    expect(reads).toBe(9 * fits);
    if (from === 2 ** 52) expect(path.length).toBeGreaterThan(1);
    for (const segment of path) {
      if (segment.kind !== 'quartic') throw new Error('Expected a fitted cell');
      let error = 0;
      for (const x of [0.125, 0.375, 0.625, 0.875]) {
        const at = segment.from + x * (segment.to - segment.from);
        error = Math.max(error, Math.abs(linear(at) - evaluateCell(segment.cell, at)));
      }
      expect(segment.cell.estimatedError).toBe(error);
    }
  }
});

// A rate that starts to climb `part` of the way into millisecond 5000, as a need does where it crosses a threshold.
const climbing = (slope: number, part: number) => (t: number) => [
  slope * Math.max(0, (t - 5000 - part) / 60000),
];
const climbed = (slope: number, part: number, t: number) =>
  (slope / 2) * Math.max(0, (t - 5000 - part) / 60000) ** 2;

it('the scalar hazard path preserves every stage, including rejected trials and the millisecond floor', () => {
  for (const rate of [
    () => 0,
    (t: number) => 1e-4 * Math.exp(t / 60000),
    (t: number) => 1e-15 * Math.max(0, t - 5000.4) ** 2,
    (t: number) => required(climbing(150, 0.5)(t)[0]),
  ]) {
    const initial = [0.001];
    const coupled = integrateCell(5000, initial, 4096, (t) => [rate(t)], 1e-12, [1], [0]);
    const independent = integrateCell(5000, initial, 4096, { rate }, 1e-12, [1], [0]);
    expect(independent).toStrictEqual(coupled);
  }
  expect(() => integrateCell(0, [1, 2], 5000, { rate: () => 0 })).toThrow('one integral');
});

it.each([0.02, 0.1, 0.25, 0.37, 0.5, 0.77, 0.95])(
  'keeps a kink %s into a millisecond in one floor cell that states its error',
  (part) => {
    const slope = 150;
    const cell = integrateCell(5000, [0], 4096, climbing(slope, part));
    expect(cell.to).toBe(5001);
    expect(cell.error).toBeGreaterThan(1e-12);
    expect(cell.error).toBeLessThanOrEqual(FLOOR_CELL_ERROR);
    expect(required(cell.cells[0]).estimatedError).toBe(cell.error);
    const actual = Math.abs(required(cell.values[0]) - climbed(slope, part, 5001));
    expect(actual).toBeGreaterThan(1e-12);
    expect(actual).toBeLessThanOrEqual(cell.error * 1.1);
    // The way on is smooth again, and later cells grow back.
    let at = cell.to,
      width = cell.nextWidth,
      cells = 0;
    while (at < 20_000) {
      const next = integrateCell(at, [0], width, climbing(slope, part));
      expect(next.error).toBeLessThanOrEqual(1e-12);
      at = next.to;
      width = next.nextWidth;
      cells++;
    }
    expect(cells).toBeLessThan(20);
  },
);
it('still refuses a floor cell above the bound: a steeper kink, or a jump of the rate', () => {
  expect(() => integrateCell(5000, [0], 4096, climbing(1000, 0.5))).toThrow('numerical cell unresolved');
  expect(() => integrateCell(5000, [0], 4096, (t) => [t > 5000.5 ? 0.01 : 0])).toThrow(
    'numerical cell unresolved',
  );
});

it('keeps a tiny onset nondecreasing at the one-millisecond floor', () => {
  const opening = 9000;
  const input = (t: number) => [1e-15 * Math.max(0, t - opening - 0.4) ** 2];
  const solved = integrateCell(opening, [0], 1, input, 1e-12, [1], [0]);
  const end = required(solved.values[0]);
  expect(end).toBeGreaterThan(0);
  const cell = required(solved.cells[0]);
  let last = 0;
  for (let i = 1; i <= 16; i++) {
    const value = evaluateCell(cell, opening + i / 16);
    expect(value).toBeGreaterThanOrEqual(last);
    last = value;
  }
  expect(last).toBe(end);
  expect(() => integrateCell(opening, [0], 1, () => [-1e-15], 1e-12, [1], [0])).toThrow('nonmonotone hazard');
});
