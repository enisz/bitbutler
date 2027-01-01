import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { PeersEditor } from './peers-editor';

const TOAST = 'components.modals.peers-editor.toast';

describe('PeersEditor', () => {
  let fixture: ComponentFixture<PeersEditor>;
  const modal = { close: vi.fn(), dismiss: vi.fn() };
  const toast = { danger: vi.fn(), success: vi.fn(), warning: vi.fn() };
  const addPeers = vi.fn();
  const preferences = vi.fn();

  const q = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
  const save = async (value: string) => {
    fixture.componentInstance.control.setValue(value);
    fixture.detectChanges();
    q('peers-save').click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.resetAllMocks();
    addPeers.mockResolvedValue({ added: 2, failed: 0 });
    preferences.mockResolvedValue({ banned_IPs: '' });
    TestBed.configureTestingModule({
      imports: [PeersEditor],
      providers: [
        { provide: NgbActiveModal, useValue: modal },
        { provide: ToastService, useValue: toast },
        { provide: QbService, useValue: { app: { preferences }, torrents: { addPeers } } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('srv') } },
      ],
    });
    fixture = TestBed.createComponent(PeersEditor);
    fixture.componentRef.setInput('hash', 'h1');
    fixture.detectChanges();
  });

  it('adds each peer once, says so and closes', async () => {
    expect(q('peers-save').disabled).toBe(true);
    await save(' 1.2.3.4:6881\r\n\n[::1]:6881 \n1.2.3.4:6881');
    expect(addPeers).toHaveBeenCalledWith('srv', 'h1', ['1.2.3.4:6881', '[::1]:6881'], {
      suppressErrors: true,
    });
    expect(toast.success).toHaveBeenCalledWith(`${TOAST}.added`, `${TOAST}.added-title`);
    expect(modal.close).toHaveBeenCalled();
  });

  it('marks a wrong line only when saving', async () => {
    fixture.componentInstance.control.setValue('1.2.3.4');
    fixture.detectChanges();
    expect(q('peers-error').textContent?.trim()).toBe('');
    await save('1.2.3.4:1\n1.2.3.4');
    expect(q('peers-error').textContent).toContain('peers-editor.error');
    expect(addPeers).not.toHaveBeenCalled();
  });

  it('names the banned ones and adds nothing until they are taken out', async () => {
    preferences.mockResolvedValue({ banned_IPs: '1.2.3.4\n2001:db8::1' });
    await save('1.2.3.4:1\n1.2.3.5:1\n[2001:DB8:0::1]:2');
    expect(fixture.componentInstance['banned']()).toEqual(['1.2.3.4:1', '[2001:DB8:0::1]:2']);
    expect(q('peers-error').textContent).toContain('peers-editor.banned');
    expect(addPeers).not.toHaveBeenCalled();
    expect(modal.close).not.toHaveBeenCalled();

    fixture.componentInstance.control.setValue('1.2.3.5:1');
    fixture.detectChanges();
    expect(q('peers-error').textContent?.trim()).toBe('');
    await save('1.2.3.5:1');
    expect(addPeers).toHaveBeenCalledOnce();
  });

  it('warns when the server refused some of them', async () => {
    addPeers.mockResolvedValue({ added: 1, failed: 1 });
    await save('1.2.3.4:1\n1.2.3.5:1');
    expect(toast.warning).toHaveBeenCalledWith(`${TOAST}.some`, `${TOAST}.some-title`);
    expect(modal.close).toHaveBeenCalled();
  });

  it('stays open when none was added or the request failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    addPeers.mockResolvedValue({ added: 0, failed: 1 });
    await save('1.2.3.4:1');
    expect(toast.danger).toHaveBeenLastCalledWith(`${TOAST}.refused`, `${TOAST}.failed-title`);
    addPeers.mockRejectedValue(new Error('no'));
    await save('1.2.3.4:1');
    expect(toast.danger).toHaveBeenLastCalledWith('no', `${TOAST}.failed-title`);
    expect(modal.close).not.toHaveBeenCalled();
  });
});
