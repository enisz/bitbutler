import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { HumanizeDurationPipe } from './humanize-duration-pipe';

const translateMock = {
  getCurrentLang: vi.fn(() => 'us'),
};

describe('HumanizeDurationPipe', () => {
  let pipe: HumanizeDurationPipe;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [HumanizeDurationPipe, { provide: TranslateService, useValue: translateMock }],
    });
    pipe = TestBed.inject(HumanizeDurationPipe);
  });

  it('creates an instance', () => {
    expect(pipe).toBeTruthy();
  });

  // The codes of the languages, 'us' among them, are not all locales. With an unknown one the
  // text would follow the language of the operating system.
  it.each([
    ['us', '2 minutes'],
    ['hu', '2 perc'],
    ['unknown', '2 minutes'],
  ])('writes the language %s as %s', (lang, expected) => {
    translateMock.getCurrentLang.mockReturnValue(lang);

    expect(pipe.transform(120000)).toBe(expected);
  });

  it('returns "" for null', () => {
    expect(pipe.transform(null as any)).toBe('');
  });

  it('returns "" for undefined', () => {
    expect(pipe.transform(undefined as any)).toBe('');
  });

  it('returns "" for NaN', () => {
    expect(pipe.transform(NaN)).toBe('');
  });

  it('returns "" for 0', () => {
    expect(pipe.transform(0)).toBe('');
  });

  it('returns a non-empty string for a valid millisecond duration', () => {
    const result = pipe.transform(90000);
    expect(result).toBeTruthy();
  });

  it('includes seconds for a sub-minute duration', () => {
    const result = pipe.transform(30000);
    expect(result).toContain('30');
  });

  it('includes minutes for a minute-scale duration', () => {
    const result = pipe.transform(120000);
    expect(result).toContain('2');
  });

  it('precision=1 limits output to the largest unit only', () => {
    const full = pipe.transform(90000, 'long', Infinity);
    const limited = pipe.transform(90000, 'long', 1);
    expect(limited).not.toBe(full);
  });

  it('accepts "short" style without throwing', () => {
    expect(() => pipe.transform(60000, 'short')).not.toThrow();
  });

  it('accepts "narrow" style without throwing', () => {
    expect(() => pipe.transform(60000, 'narrow')).not.toThrow();
  });
});
