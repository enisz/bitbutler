import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ContextMenuEntry } from '../../pages/main/grid/context-menu/context-menu.types';
import { CommandBusService } from '../../services/command-bus.service';
import { BbMenuSheet } from './bb-menu-sheet';

describe('BbMenuSheet', () => {
  let fixture: ComponentFixture<BbMenuSheet>;
  const emit = vi.fn();
  const fn = vi.fn();
  const entries: ContextMenuEntry[] = [
    { kind: 'header', label: 'Section' },
    { kind: 'item', id: 'run', label: 'Run', action: fn },
    { kind: 'divider' },
    { kind: 'item', id: 'cmd', label: 'Command', action: { type: 'TORRENT_RECHECK' } },
    { kind: 'item', id: 'del', label: 'Delete', variant: 'danger' },
    { kind: 'item', id: 'off', label: 'Off', disabled: true },
  ];
  const root = () => fixture.nativeElement as HTMLElement;
  const entry = (id: string) =>
    root().querySelector(`[data-testid="more-entry-${id}"]`) as HTMLButtonElement;

  beforeEach(() => {
    emit.mockReset();
    fn.mockReset();
    TestBed.configureTestingModule({
      imports: [BbMenuSheet],
      providers: [{ provide: CommandBusService, useValue: { emit } }],
    });
    fixture = TestBed.createComponent(BbMenuSheet);
    fixture.componentRef.setInput('title', 'seedbox');
    fixture.componentRef.setInput('subtitle', 'https://seedbox.example.net');
    fixture.componentRef.setInput('entries', entries);
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
  });

  it('renders headers, dividers and items, the subtitle under the title', () => {
    expect(root().querySelector('.bb-sheet__title')?.textContent).toContain('seedbox');
    expect(root().querySelector('.bb-menu-sheet__subtitle')?.textContent).toContain(
      'https://seedbox.example.net',
    );
    expect(root().querySelector('.bb-more__header')?.textContent).toContain('Section');
    expect(root().querySelectorAll('.dropdown-divider')).toHaveLength(1);
    expect(root().querySelectorAll('.bb-more__item')).toHaveLength(4);
  });

  it('runs a function action and closes', () => {
    entry('run').click();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('emits a command action on the command bus', () => {
    entry('cmd').click();
    expect(emit).toHaveBeenCalledWith({ type: 'TORRENT_RECHECK' });
  });

  it('passes on a picked color and closes', () => {
    const pick = vi.fn();
    fixture.componentRef.setInput('entries', [{ kind: 'colors', selected: null, pick }]);
    fixture.detectChanges();
    root().querySelector<HTMLButtonElement>('[data-testid="color-blue"]')!.click();
    expect(pick).toHaveBeenCalledWith('blue');
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('marks a danger item with text-danger and disables a disabled one', () => {
    expect(entry('del').classList).toContain('text-danger');
    expect(entry('off').disabled).toBe(true);
  });
});
