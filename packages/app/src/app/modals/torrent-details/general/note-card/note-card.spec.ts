import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { CommandBusService } from '../../../../services/command-bus.service';
import { ServerStoreService } from '../../../../services/server-store.service';
import { ToastService } from '../../../../services/toast.service';
import { TorrentNotesService } from '../../../../services/torrent-notes.service';
import { NOTE_SAVE_DELAY_MS, NoteCard } from './note-card';

describe('NoteCard', () => {
  let fixture: ComponentFixture<NoteCard>;
  const stored = signal('');
  const set = vi.fn();
  const danger = vi.fn();
  const commands$ = new Subject<unknown>();
  const field = () => fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
  /** Rendering waits for a timer, and the timers are fake. */
  const settle = async () => {
    const stable = fixture.whenStable();
    await vi.advanceTimersByTimeAsync(0);
    await stable;
  };
  const type = async (value: string) => {
    field().value = value;
    field().dispatchEvent(new Event('input'));
    await settle();
  };

  const create = async (focusOnOpen = false) => {
    fixture = TestBed.createComponent(NoteCard);
    document.body.append(fixture.nativeElement);
    fixture.componentRef.setInput('hash', 'a');
    fixture.componentRef.setInput('focusOnOpen', focusOnOpen);
    await settle();
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    stored.set('kept');
    danger.mockReset();
    set.mockReset().mockImplementation(async (_hash: string, text: string) => {
      stored.set(text.trim());
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: TorrentNotesService, useValue: { textOf: () => stored(), set } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('s1') } },
        { provide: ToastService, useValue: { danger } },
        { provide: CommandBusService, useValue: { commands$ } },
      ],
    });
  });

  afterEach(() => {
    fixture.nativeElement.remove();
    vi.useRealTimers();
  });

  it('shows the note and how long it is', async () => {
    await create();
    expect(field().value).toBe('kept');
    expect(fixture.nativeElement.textContent).toContain('4 / 1000');
    expect(document.activeElement).not.toBe(field());
  });

  it('takes the focus when it was opened for the note', async () => {
    await create(true);
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(4);
  });

  it('saves once, after typing has stopped', async () => {
    await create();
    await type('one');
    await type('one two ');
    expect(set).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(NOTE_SAVE_DELAY_MS);
    expect(set.mock.calls).toEqual([['a', 'one two ', 's1']]);
  });

  it('leaves the text alone while it is typed, although the stored one is trimmed', async () => {
    await create();
    await type('one ');
    await vi.advanceTimersByTimeAsync(NOTE_SAVE_DELAY_MS);
    await settle();
    expect(field().value).toBe('one ');
    field().dispatchEvent(new Event('blur'));
    await vi.advanceTimersByTimeAsync(0);
    await settle();
    expect(field().value).toBe('one');
  });

  it('saves at once when the field is left or the window closes', async () => {
    await create();
    await type('left');
    field().dispatchEvent(new Event('blur'));
    expect(set).toHaveBeenCalledTimes(1);
    await type('closed');
    fixture.destroy();
    expect(set).toHaveBeenLastCalledWith('a', 'closed', 's1');
  });

  it('saves nothing when nothing was typed', async () => {
    await create();
    field().dispatchEvent(new Event('blur'));
    fixture.destroy();
    expect(set).not.toHaveBeenCalled();
  });

  it('does not bring back the note of a torrent that was just deleted', async () => {
    await create();
    await type('late');
    commands$.next({ type: 'TORRENT_DELETED', hash: 'a' });
    fixture.destroy();
    expect(set).not.toHaveBeenCalled();
  });

  it('tells when saving fails and keeps the text', async () => {
    set.mockRejectedValue(new Error('disk full'));
    await create();
    await type('new');
    field().dispatchEvent(new Event('blur'));
    await vi.advanceTimersByTimeAsync(0);
    expect(danger).toHaveBeenCalledWith('disk full', expect.stringContaining('save-failed'));
    expect(field().value).toBe('new');
  });
});
