import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PlatformService } from '../../../services/platform.service';
import { TorrentGroupHeader } from './torrent-group-header';

describe('TorrentGroupHeader', () => {
  const isPhone = signal(false);
  const group = {
    key: 'Films',
    label: 'Films',
    items: [1, 2, 3],
    size: 3 * 1024 ** 3,
    dlspeed: 0,
    upspeed: 1024,
    closed: false,
  };

  const create = () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PlatformService, useValue: { isPhone } }],
    });
    const fixture = TestBed.createComponent(TorrentGroupHeader);
    fixture.componentRef.setInput('group', group);
    fixture.detectChanges();
    return { fixture, button: fixture.nativeElement.querySelector('button') as HTMLButtonElement };
  };

  it('shows the name, the size and only the speeds there are', () => {
    const { button } = create();
    expect(button.textContent).toContain('Films');
    expect(button.textContent).toContain('3 GB');
    expect(button.querySelector('.bb-group__speeds')!.textContent!.trim()).toBe('1 KB/s');
  });

  it('is a button that tells whether the group is open', () => {
    const { fixture, button } = create();
    const toggled = vi.fn();
    fixture.componentInstance.toggled.subscribe(toggled);
    button.click();
    expect(toggled).toHaveBeenCalled();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fixture.componentRef.setInput('group', { ...group, closed: true });
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});
