import { ago } from './ago';

describe('ago', () => {
  it.each([
    [0, 'now'],
    [-5000, 'now'],
    [14000, 'seconds'],
    [120000, 'minutes'],
    [114000, 'both'],
  ])('%i ms is the form %s', (ms, form) => {
    expect(ago(ms).key).toBe(`general.ago.${form}`);
  });

  it('splits the time', () => {
    expect(ago(114000).params).toEqual({ minutes: 1, seconds: 54 });
  });
});
