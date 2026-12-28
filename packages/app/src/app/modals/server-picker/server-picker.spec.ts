import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { CommandBusService } from '../../services/command-bus.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ServerPicker } from './server-picker';

describe('ServerPicker', () => {
  let fixture: ComponentFixture<ServerPicker>;
  const emit = vi.fn();
  const modal = { close: vi.fn(), dismiss: vi.fn() };

  const radios = () =>
    Array.from(fixture.nativeElement.querySelectorAll('input[type="radio"]')) as HTMLInputElement[];

  // jsdom's click() sends detail 0, which is what a keyboard activation looks like.
  const pointerClick = (el: HTMLElement) =>
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  const pressEnter = (el: HTMLElement) => {
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    el.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    emit.mockReset();
    modal.close.mockReset();
    TestBed.configureTestingModule({
      imports: [ServerPicker, TranslateModule.forRoot()],
      providers: [
        { provide: CommandBusService, useValue: { emit } },
        { provide: NgbActiveModal, useValue: modal },
        {
          provide: ServerStoreService,
          useValue: {
            currentServerId: signal('b'),
            servers: signal([
              { id: 'a', name: 'Home', protocol: 'http', host: 'nas', port: 8080 },
              { id: 'b', name: '', protocol: 'https', host: 'seed.example', port: 443 },
            ]),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ServerPicker);
    fixture.detectChanges();
  });

  it('lists every server with its URL', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Home');
    expect(text).toContain('http://nas:8080');
    expect(text).toContain('seed.example');
    expect(text).toContain('https://seed.example:443');
  });

  it('marks the active server', () => {
    expect(radios().map((radio) => radio.checked)).toEqual([false, true]);
  });

  it('choosing another server emits UI_SERVER_SWITCH and closes', () => {
    pointerClick(radios()[0]);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith({ type: 'UI_SERVER_SWITCH', id: 'a' });
    expect(modal.close).toHaveBeenCalled();
  });

  it('choosing the active server only closes', () => {
    pointerClick(radios()[1]);
    expect(emit).not.toHaveBeenCalled();
    expect(modal.close).toHaveBeenCalled();
  });

  it('arrow keys move the choice without switching or closing', () => {
    radios()[0].click();
    expect(emit).not.toHaveBeenCalled();
    expect(modal.close).not.toHaveBeenCalled();
  });

  it('Enter chooses the focused server', () => {
    pressEnter(radios()[0]);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith({ type: 'UI_SERVER_SWITCH', id: 'a' });
    expect(modal.close).toHaveBeenCalled();
  });

  // Closing gives the focus back to the trigger, which the same Enter would then press.
  it('Enter does not carry over to the button that opened the picker', () => {
    expect(pressEnter(radios()[0]).defaultPrevented).toBe(true);
  });

  it('Enter on the active server only closes', () => {
    pressEnter(radios()[1]);
    expect(emit).not.toHaveBeenCalled();
    expect(modal.close).toHaveBeenCalled();
  });

  // Navigation is ignored while a modal is open, so the command waits for the sheet to go.
  it('Manage servers closes, then emits UI_MANAGE_SERVERS', async () => {
    fixture.nativeElement.querySelector('[data-testid="manage-servers"]').click();
    expect(modal.close).toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();

    await new Promise((resolve) => setTimeout(resolve));
    expect(emit).toHaveBeenCalledWith({ type: 'UI_MANAGE_SERVERS' });
  });
});
