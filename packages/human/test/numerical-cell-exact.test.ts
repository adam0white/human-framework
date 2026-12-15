import { expect, it } from 'vitest';
import { FLOOR_CELL_ERROR, integrateCell, required } from '../src/body/span.ts';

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

// A rate that starts to climb `part` of the way into millisecond 5000, as a need does where it crosses a threshold.
const climbing = (slope: number, part: number) => (t: number) => [
  slope * Math.max(0, (t - 5000 - part) / 60000),
];
const climbed = (slope: number, part: number, t: number) =>
  (slope / 2) * Math.max(0, (t - 5000 - part) / 60000) ** 2;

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
