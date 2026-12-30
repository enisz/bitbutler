import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { FilterService } from '../../services/filter.service';
import { PlatformService } from '../../services/platform.service';
import { TorrentNotesService } from '../../services/torrent-notes.service';
import { BbNoteIcon } from './bb-note-icon';

describe('BbNoteIcon', () => {
  let fixture: ComponentFixture<BbNoteIcon>;
  const text = signal('');
  const external = signal<{ noteHashes?: Set<string> | null }>({});
  const isTouch = signal(false);
  const icon = () => fixture.nativeElement.querySelector('.bb-note-icon') as HTMLElement | null;

  beforeEach(async () => {
    text.set('first line\nsecond');
    external.set({});
    isTouch.set(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: TorrentNotesService, useValue: { textOf: () => text() } },
        { provide: FilterService, useValue: { external } },
        { provide: PlatformService, useValue: { isTouch } },
      ],
    });
    fixture = TestBed.createComponent(BbNoteIcon);
    fixture.componentRef.setInput('hash', 'a');
    await fixture.whenStable();
  });

  const tooltip = () =>
    fixture.debugElement.query(By.directive(NgbTooltip)).injector.get(NgbTooltip);

  it('shows the note in its tooltip', () => {
    expect(tooltip().ngbTooltip).toBe('first line\nsecond');
    expect(tooltip().tooltipClass).toBe('bb-tooltip-multiline');
    expect(tooltip().disableTooltip).toBe(false);
  });

  it('is empty without a note and appears with one', async () => {
    text.set('');
    await fixture.whenStable();
    expect(icon()).toBeNull();
    text.set('x');
    await fixture.whenStable();
    expect(icon()).not.toBeNull();
  });

  it('is marked when the search found the note', async () => {
    expect(icon()!.classList).not.toContain('bb-note-icon--match');
    external.set({ noteHashes: new Set(['a']) });
    await fixture.whenStable();
    expect(icon()!.classList).toContain('bb-note-icon--match');
  });

  it('has no tooltip on touch, where a tap opens the torrent', async () => {
    isTouch.set(true);
    await fixture.whenStable();
    expect(tooltip().disableTooltip).toBe(true);
  });
});
