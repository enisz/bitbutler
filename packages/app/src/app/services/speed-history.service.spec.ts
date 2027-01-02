import { TestBed } from '@angular/core/testing';
import { SpeedHistoryService } from './speed-history.service';

describe('SpeedHistoryService', () => {
  it('adds the speeds of the state, and starts over for another server only', () => {
    const service = TestBed.inject(SpeedHistoryService);
    service.useServer('a');
    service.add(null, 2000);
    expect(service.samples()).toEqual([]);

    service.add({ dl_info_speed: 5, up_info_speed: 7 } as never, 2000);
    service.useServer('a');
    expect(service.samples()).toMatchObject([{ down: 5, up: 7, interval: 2000 }]);

    service.useServer('b');
    expect(service.samples()).toEqual([]);
  });
});
