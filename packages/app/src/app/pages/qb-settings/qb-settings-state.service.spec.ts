import { QbSettingsStateService } from './qb-settings-state.service';

describe('QbSettingsStateService', () => {
  it('holds the loaded preferences', () => {
    const state = new QbSettingsStateService();
    expect(state.preferences()).toBeNull();

    state.setPreferences({ save_path: '/data' } as never);

    expect(state.preferences()).toEqual({ save_path: '/data' });
  });
});
