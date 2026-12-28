import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTimeago } from 'ngx-timeago';
import { QbLogEntry, QbLogMessageType } from '../../../../models/qbittorrent.model';
import { DateFormatService } from '../../../../services/date-format.service';
import { CARD_STEP, ServerLogCards } from './server-log-cards';

describe('ServerLogCards', () => {
  let fixture: ComponentFixture<ServerLogCards>;
  const copied = vi.fn();
  const now = Math.floor(Date.now() / 1000);
  const entry = (id: number, type = QbLogMessageType.Normal): QbLogEntry => ({
    id,
    message: `message ${id}`,
    timestamp: now - 1200,
    type,
  });
  const cards = () => [...fixture.nativeElement.querySelectorAll('[data-testid=log-card]')];

  beforeEach(() => {
    copied.mockReset();
    TestBed.configureTestingModule({
      imports: [ServerLogCards],
      providers: [
        provideTranslateService(),
        provideTimeago(),
        { provide: DateFormatService, useValue: { format: (value: number) => `date ${value}` } },
      ],
    });
    fixture = TestBed.createComponent(ServerLogCards);
    fixture.componentInstance.copyMessage.subscribe(copied);
  });

  afterEach(() => vi.restoreAllMocks());

  const show = (entries: QbLogEntry[]) => {
    fixture.componentRef.setInput('entries', entries);
    fixture.detectChanges();
  };

  it('shows the full date, the time ago, the level and the message', () => {
    show([entry(1, QbLogMessageType.Critical)]);
    const [card] = cards();
    expect(card.textContent).toContain(`date ${now - 1200}`);
    expect(card.textContent).toContain('20 minutes ago');
    expect(card.textContent).toContain('message 1');
    expect(card.textContent).toContain('level.critical');
    expect(card.classList).toContain('bb-log-card--critical');
  });

  it('copies on a click and on Enter, but not when a text was selected', () => {
    show([entry(1)]);
    const [card] = cards();
    card.click();
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(copied).toHaveBeenCalledTimes(2);

    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'mess' } as Selection);
    card.click();
    expect(copied).toHaveBeenCalledTimes(2);
  });

  it('adds more cards near the end of the scroll', () => {
    show(Array.from({ length: CARD_STEP + 5 }, (_, i) => entry(i)));
    expect(cards()).toHaveLength(CARD_STEP);
    fixture.nativeElement.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(cards()).toHaveLength(CARD_STEP + 5);
  });
});
