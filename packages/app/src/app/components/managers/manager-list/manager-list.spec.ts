import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlatformService } from '../../../services/platform.service';
import { ManagerList } from './manager-list';

interface Item {
  id: string;
  name: string;
}

describe('ManagerList', () => {
  let fixture: ComponentFixture<ManagerList<Item>>;
  let list: ManagerList<Item>;
  const isTouch = signal(false);
  const items: Item[] = [
    { id: '1', name: 'alpha' },
    { id: '2', name: 'beta' },
    { id: '3', name: 'gamma' },
  ];
  const [alpha, beta, gamma] = items;
  const click = (init: MouseEventInit = {}) => new MouseEvent('click', init);
  const ids = () => list.selected().map((i) => i.id);

  beforeEach(() => {
    isTouch.set(false);
    TestBed.configureTestingModule({
      imports: [ManagerList],
      providers: [{ provide: PlatformService, useValue: { isTouch } }],
    });
    fixture = TestBed.createComponent<ManagerList<Item>>(ManagerList);
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('trackBy', (i: Item) => i.id);
    fixture.componentRef.setInput('filterFn', (i: Item, text: string) =>
      i.name.includes(text.toLowerCase()),
    );
    fixture.detectChanges();
    list = fixture.componentInstance;
  });

  it('filters by text', () => {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'MM';
    input.dispatchEvent(new Event('input'));

    expect(list.filterText()).toBe('MM');
    expect(list.visible()).toEqual([gamma]);
  });

  it('click selects, ctrl toggles, shift selects a range', () => {
    list.onClick(alpha, click());
    list.onClick(beta, click());
    expect(ids()).toEqual(['2']);

    list.onClick(alpha, click({ ctrlKey: true }));
    expect(ids().sort()).toEqual(['1', '2']);
    list.onClick(alpha, click({ metaKey: true }));
    expect(ids()).toEqual(['2']);

    list.onClick(alpha, click());
    list.onClick(gamma, click({ shiftKey: true }));
    expect(ids()).toEqual(['1', '2', '3']);
  });

  it('double click emits edit', () => {
    const edit = vi.fn();
    list.edit.subscribe(edit);

    list.onDoubleClick(beta);

    expect(edit).toHaveBeenCalledWith(beta);
  });

  it('touch tap emits edit and long press selects', () => {
    isTouch.set(true);
    const edit = vi.fn();
    list.edit.subscribe(edit);

    list.onClick(alpha, click());
    expect(edit).toHaveBeenCalledWith(alpha);
    expect(ids()).toEqual([]);

    list.onLongPress(beta);
    list.onClick(gamma, click());
    expect(ids()).toEqual(['2', '3']);
    expect(edit).toHaveBeenCalledOnce();
  });

  it('a right click selects the row it hit and reports the selection', () => {
    const menu = vi.fn();
    list.contextMenu.subscribe(menu);
    list.onClick(alpha, click());
    const event = new MouseEvent('contextmenu', { cancelable: true });

    list.onContextMenu(beta, event);

    expect(event.defaultPrevented).toBe(true);
    expect(menu).toHaveBeenCalledWith({ items: [beta], event });
  });

  it('forgets selected items that disappear and keeps the newest objects', async () => {
    list.onClick(alpha, click());
    list.onClick(beta, click({ ctrlKey: true }));
    const renamed = { id: '2', name: 'beta 2' };

    fixture.componentRef.setInput('items', [renamed, gamma]);
    await fixture.whenStable();

    expect(list.selected()).toEqual([renamed]);
  });
});
