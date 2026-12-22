import { SettingsStateService } from './settings-state.service';

describe('SettingsStateService', () => {
  it('restores the defaults of the pane that registered them', () => {
    const state = new SettingsStateService();
    const general = vi.fn();
    const polling = vi.fn();
    state.registerPaneActions('general', { restoreDefaults: general });
    state.registerPaneActions('polling', { restoreDefaults: polling });

    state.restorePaneDefaults('general');
    state.restorePaneDefaults('unknown');

    expect(general).toHaveBeenCalledOnce();
    expect(polling).not.toHaveBeenCalled();
  });
});
