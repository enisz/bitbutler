import { Injectable } from '@angular/core';

export interface PaneActions {
  restoreDefaults: () => void;
}

/** Lets the settings page run the Restore defaults of whichever pane registered it. */
@Injectable()
export class SettingsStateService {
  private readonly paneActions = new Map<string, PaneActions>();

  public registerPaneActions(paneId: string, actions: PaneActions): void {
    this.paneActions.set(paneId, actions);
  }

  public restorePaneDefaults(paneId: string): void {
    this.paneActions.get(paneId)?.restoreDefaults();
  }
}
