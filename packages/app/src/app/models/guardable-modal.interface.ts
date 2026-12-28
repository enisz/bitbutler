export interface GuardableModal {
  canDeactivate(): Promise<boolean>;
}

/** What a dialog can tell about itself when something else wants to close it. */
export interface ClosableModal extends Partial<GuardableModal> {
  /** An operation is running: the dialog cannot be closed at all, only from its own buttons. */
  isBusy?(): boolean;
  /** Asked before a view change; Cancel, the X and Esc close without a question. */
  hasUnsavedChanges?(): boolean;
  /** Called after a view change closed the dialog. */
  onLeave?(): void;
}
