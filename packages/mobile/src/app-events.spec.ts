import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackButton } from './app-events.js';
import { createFakeApp } from './testing/fake-app.js';

describe('createBackButton', () => {
  let app: ReturnType<typeof createFakeApp>;
  let back: ReturnType<typeof createBackButton>;

  beforeEach(() => {
    app = createFakeApp();
    back = createBackButton(app);
  });

  it('minimizes when nobody handles it', () => {
    app.fire('backButton', { canGoBack: false });
    expect(app.minimizeApp).toHaveBeenCalledOnce();
  });

  it('minimizes only when the handler closed nothing', () => {
    const handler = vi.fn(() => true);
    back.onBack(handler);
    app.fire('backButton', { canGoBack: false });
    expect(app.minimizeApp).not.toHaveBeenCalled();
    handler.mockReturnValue(false);
    app.fire('backButton', { canGoBack: false });
    expect(app.minimizeApp).toHaveBeenCalledOnce();
  });

  it('stays open and logs when the handler fails', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    back.onBack(() => {
      throw new Error('boom');
    });
    app.fire('backButton', { canGoBack: false });
    expect(app.minimizeApp).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
  });

  it('forgets a removed handler', () => {
    const handler = vi.fn(() => true);
    back.onBack(handler)();
    app.fire('backButton', { canGoBack: false });
    expect(handler).not.toHaveBeenCalled();
  });
});
