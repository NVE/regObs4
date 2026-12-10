import { MetersToCmPipe } from './meters-to-cm.pipe';

describe('MetersToCmPipe', () => {
  const pipe = new MetersToCmPipe();

  it('converts meters to centimeters with two decimals by default', () => {
    expect(pipe.transform(1.23456)).toBe(123.46);
  });

  it('rounds to the given number of decimals', () => {
    expect(pipe.transform(0.5, 0)).toBe(50);
  });

  it('passes null and undefined through', () => {
    expect(pipe.transform(null)).toBeNull();
    expect(pipe.transform(undefined)).toBeUndefined();
  });
});
