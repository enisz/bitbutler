import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { OpenFilesService } from '../../services/open-files.service';
import { ToastService } from '../../services/toast.service';
import { BbDropOverlay } from './bb-drop-overlay';

describe('BbDropOverlay', () => {
  let fixture: ComponentFixture<BbDropOverlay>;
  const openFiles = { openDropped: vi.fn(), addLinks: vi.fn() };
  const warning = vi.fn();
  const router = { url: '/pages/torrent-list' };

  const file = (name: string) => new File([''], name);
  const send = (
    type: string,
    {
      files = [],
      data = {},
      target = document.body,
      ...rest
    }: Record<string, unknown> & {
      files?: File[];
      data?: Record<string, string>;
      target?: Element;
    } = {},
  ) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const dataTransfer = {
      files,
      types: [...Object.keys(data), ...(files.length ? ['Files'] : [])],
      getData: (key: string) => data[key] ?? '',
      dropEffect: '',
    };
    Object.assign(event, { dataTransfer, relatedTarget: null, ...rest });
    target.dispatchEvent(event);
    fixture.detectChanges();
    return { prevented: event.defaultPrevented, effect: dataTransfer.dropEffect };
  };
  const overlay = () => fixture.nativeElement.querySelector('[data-testid="drop-overlay"]');

  beforeEach(() => {
    vi.clearAllMocks();
    router.url = '/pages/torrent-list';
    TestBed.configureTestingModule({
      imports: [BbDropOverlay],
      providers: [
        { provide: OpenFilesService, useValue: openFiles },
        { provide: ToastService, useValue: { warning } },
        { provide: Router, useValue: router },
      ],
    });
    fixture = TestBed.createComponent(BbDropOverlay);
    fixture.detectChanges();
  });

  it('shows itself while something is over the window', () => {
    expect(overlay()).toBeNull();
    expect(send('dragover', { files: [file('a.torrent')] })).toEqual({
      prevented: true,
      effect: 'copy',
    });
    expect(overlay().textContent).toContain('components.drop-overlay.ready');
    send('dragleave', { relatedTarget: document.body });
    expect(overlay()).not.toBeNull();
    send('dragleave');
    expect(overlay()).toBeNull();
  });

  it('opens the torrent files, and leaves out the others', () => {
    const files = [file('a.torrent'), file('b.txt'), file('C.TORRENT')];
    expect(send('drop', { files }).prevented).toBe(true);
    expect(openFiles.openDropped).toHaveBeenCalledWith([files[0], files[2]]);
    expect(overlay()).toBeNull();
  });

  it('takes the links of a dragged link or text', () => {
    send('drop', { data: { 'text/uri-list': '# a\r\nmagnet:?xt=1\r\nhttps://a.example/x' } });
    expect(openFiles.addLinks).toHaveBeenLastCalledWith(['magnet:?xt=1', 'https://a.example/x']);
    send('drop', { data: { 'text/plain': 'see magnet:?xt=2 magnet:?xt=2' } });
    expect(openFiles.addLinks).toHaveBeenLastCalledWith(['magnet:?xt=2']);
  });

  it('says so when there is nothing to add, also for a picture with an address', () => {
    send('drop', { files: [file('a.png')], data: { 'text/uri-list': 'https://a.example/a.png' } });
    send('drop', { data: { 'text/plain': 'hello' } });
    expect(warning).toHaveBeenCalledTimes(2);
    expect(openFiles.addLinks).not.toHaveBeenCalled();
  });

  it('looks the same before signing in, but asks for that when something is dropped', () => {
    router.url = '/login';
    const files = [file('a.torrent')];
    expect(send('dragover', { files })).toEqual({ prevented: true, effect: 'copy' });
    expect(overlay().textContent).toContain('components.drop-overlay.ready');
    expect(send('drop', { files }).prevented).toBe(true);
    send('drop', { data: { 'text/plain': 'magnet:?xt=1' } });
    expect(warning).toHaveBeenCalledTimes(2);
    expect(warning).toHaveBeenLastCalledWith(
      'components.drop-overlay.signed-out',
      'components.drop-overlay.signed-out-title',
    );
    expect(openFiles.openDropped).not.toHaveBeenCalled();
    expect(openFiles.addLinks).not.toHaveBeenCalled();
  });

  it('leaves a text for a field alone, but not a file', () => {
    const target = document.body.appendChild(document.createElement('textarea'));
    expect(send('drop', { target, data: { 'text/plain': 'magnet:?xt=1' } }).prevented).toBe(false);
    expect(openFiles.addLinks).not.toHaveBeenCalled();
    expect(send('drop', { target, files: [file('a.torrent')] }).prevented).toBe(true);
    target.remove();
  });

  it('leaves alone what is dragged inside the window', () => {
    const data = { 'text/plain': 'magnet:?xt=1' };
    send('dragstart');
    expect(send('dragover', { data }).prevented).toBe(false);
    expect(overlay()).toBeNull();
    send('dragend');
    expect(send('dragover', { data }).prevented).toBe(true);
  });

  it('stops listening when it is gone', () => {
    fixture.destroy();
    const event = new Event('dragover', { cancelable: true });
    Object.assign(event, { dataTransfer: { types: ['Files'], files: [] } });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
