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
    radios()[0].click();
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith({ type: 'UI_SERVER_SWITCH', id: 'a' });
    expect(modal.close).toHaveBeenCalled();
  });

  it('choosing the active server only closes', () => {
    radios()[1].click();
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
