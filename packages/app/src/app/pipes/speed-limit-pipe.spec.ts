import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { SpeedLimitPipe } from './speed-limit-pipe';

const translateMock = {
  instant: (key: string) => key,
};

describe('SpeedLimitPipe', () => {
  let pipe: SpeedLimitPipe;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SpeedLimitPipe, { provide: TranslateService, useValue: translateMock }],
    });
    pipe = TestBed.inject(SpeedLimitPipe);
  });

  it('creates an instance', () => {
    expect(pipe).toBeTruthy();
  });

  it('returns the "no-limit" translation key for a limit of 0', () => {
    expect(pipe.transform(0)).toBe('general.limit.no-limit');
  });

  it('returns the "no-limit" translation key for a negative limit', () => {
    expect(pipe.transform(-1)).toBe('general.limit.no-limit');
  });

  it('formats a speed limit in bytes/s', () => {
    expect(pipe.transform(1024)).toBe('1 KB/s');
  });

  it('formats a speed limit in MB/s', () => {
    expect(pipe.transform(1048576)).toBe('1 MB/s');
  });

  it('appends "/s" suffix to the formatted size', () => {
    expect(pipe.transform(2048)).toMatch(/\/s$/);
  });
});
