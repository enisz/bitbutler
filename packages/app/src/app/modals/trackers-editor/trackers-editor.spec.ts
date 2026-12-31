import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { footerOrder } from '../../test-utils/footer-order';
import { NEW_TIER, TrackersEditor } from './trackers-editor';

describe('TrackersEditor', () => {
  let fixture: ComponentFixture<TrackersEditor>;
  const modal = { close: vi.fn(), dismiss: vi.fn() };
  const toast = { danger: vi.fn() };
  const torrents = { addTrackers: vi.fn(), editTracker: vi.fn() };

  const q = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
  const type = (value: string) => {
    fixture.componentInstance.control.setValue(value);
    fixture.componentInstance.control.markAsDirty();
    fixture.detectChanges();
  };
  const save = async () => {
    q('tracker-save').click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const open = (url: string | null = null) => {
    fixture = TestBed.createComponent(TrackersEditor);
    fixture.componentRef.setInput('hash', 'h1');
    fixture.componentRef.setInput('url', url);
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    torrents.addTrackers.mockResolvedValue(undefined);
    torrents.editTracker.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [TrackersEditor],
      providers: [
        { provide: NgbActiveModal, useValue: modal },
        { provide: ToastService, useValue: toast },
        { provide: QbService, useValue: { torrents } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('srv') } },
      ],
    });
  });

  const has = (...trackers: [string, number][]) => {
    fixture.componentRef.setInput(
      'trackers',
      trackers.map(([url, tier]) => ({ url, tier })),
    );
    fixture.detectChanges();
  };
  const added = () => torrents.addTrackers.mock.calls[0][2];

  it('leaves out what the torrent has and counts it', async () => {
    open();
    has(['udp://a.example:1', 0]);
    type('udp://A.example:1\n\n udp://b.example:1 \r\nudp://b.example:1');
    expect(q('tracker-hint').textContent).toContain('trackers-editor.counts');
    await save();
    expect(torrents.addTrackers).toHaveBeenCalledWith('srv', 'h1', ['', 'udp://b.example:1'], {
      suppressErrors: true,
    });
    expect(modal.close).toHaveBeenCalled();
  });

  it('cannot add only what the torrent has', () => {
    open();
    has(['udp://a.example:1', 0]);
    type('udp://a.example:1');
    expect(q('tracker-save').disabled).toBe(true);
  });

  it('gives each a tier of its own after the present ones, whatever the empty lines', async () => {
    open();
    has(['udp://a.example:1', 1]);
    type('udp://b.example:1\nudp://c.example:1\n\n\nudp://d.example:1');
    expect(q('tracker-tier-hint').textContent).toContain('tier.new-hint');
    await save();
    expect(added()).toEqual([
      '',
      '',
      'udp://b.example:1',
      '',
      'udp://c.example:1',
      '',
      'udp://d.example:1',
    ]);
  });

  it('puts all of them on the tier that was chosen', async () => {
    open();
    has(['udp://a.example:1', 1]);
    type('udp://b.example:1\n\nudp://c.example:1');
    fixture.componentInstance.tier.setValue(1);
    fixture.detectChanges();
    expect(q('tracker-tier-hint').textContent).toContain('tier.present-hint');
    await save();
    expect(added()).toEqual(['', 'udp://b.example:1', 'udp://c.example:1']);
  });

  it('offers a new tier and those of the torrent, with their hosts', () => {
    open();
    has(['udp://c.example:1', 2], ['udp://a.example:1', 0], ['http://b.example/', 0]);
    expect(fixture.componentInstance['tiers']()).toEqual([
      { tier: NEW_TIER, hosts: '' },
      { tier: 0, hosts: 'a.example, b.example' },
      { tier: 2, hosts: 'c.example' },
    ]);
  });

  it('has no tier to choose when it edits', () => {
    open('http://a.example/');
    expect(q('tracker-tier')).toBeNull();
  });

  it('names the first wrong line, only once a save was tried', async () => {
    open();
    type('http://a.example/\n\nb.example/x');
    expect(q('tracker-error').textContent?.trim()).toBe('');

    await save();
    expect(q('tracker-error').textContent).toContain('error.line');
    expect(torrents.addTrackers).not.toHaveBeenCalled();

    type('http://a.example/');
    expect(q('tracker-error').textContent?.trim()).toBe('');
  });

  it('cannot add nothing', () => {
    open();
    type(' \n ');
    expect(q('tracker-save').disabled).toBe(true);
  });

  it('edits one address, and only when it changed', async () => {
    open('http://a.example/');
    expect(q('tracker-save').disabled).toBe(true);
    type('http://b.example/');
    await save();
    expect(torrents.editTracker).toHaveBeenCalledWith(
      'srv',
      'h1',
      'http://a.example/',
      'http://b.example/',
      { suppressErrors: true },
    );
    expect(modal.close).toHaveBeenCalled();
  });

  it('stays open with the text when the save fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    torrents.addTrackers.mockRejectedValue(new Error('<b>refused</b>'));
    open();
    type('http://a.example/');
    await save();
    expect(toast.danger).toHaveBeenCalledWith(
      '&lt;b&gt;refused&lt;/b&gt;',
      'components.modals.trackers-editor.toast.add-failed-title',
    );
    expect(modal.close).not.toHaveBeenCalled();
    expect(fixture.componentInstance.control.value).toBe('http://a.example/');
    expect(q('tracker-save').disabled).toBe(false);
  });

  it('cannot be closed while it saves', async () => {
    let done!: () => void;
    torrents.addTrackers.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
    open();
    type('http://a.example/');
    q('tracker-save').click();
    expect(fixture.componentInstance.isBusy()).toBe(true);
    done();
    await fixture.whenStable();
    expect(fixture.componentInstance.isBusy()).toBe(false);
  });

  it('has Cancel first and the action last', () => {
    open();
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
  });
});
