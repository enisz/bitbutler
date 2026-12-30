import { Component, signal } from '@angular/core';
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

  it('renders every row in a list that takes the height it needs', () => {
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('cdk-virtual-scroll-viewport')).toBeNull();
    expect(el.querySelectorAll('.bb-manager-item').length).toBe(3);
  });

  it('filters by text', () => {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'MM';
    input.dispatchEvent(new Event('input'));

    expect(list.filterText()).toBe('MM');
    expect(list.visible()).toEqual([gamma]);
  });

  it('has grips to reorder by, but not while it is searched', () => {
    const grips = () => fixture.nativeElement.querySelectorAll('.bb-manager-grip').length;
    expect(grips()).toBe(0);
    fixture.componentRef.setInput('reorderable', true);
    fixture.detectChanges();
    expect(grips()).toBe(3);

    const moved = vi.fn();
    list.reorder.subscribe(moved);
    const drop = (previousIndex: number, currentIndex: number) =>
      list['onDrop']({ previousIndex, currentIndex } as never);
    drop(1, 1);
    expect(moved).not.toHaveBeenCalled();
    drop(2, 0);
    expect(moved).toHaveBeenCalledWith({ item: gamma, to: 0 });

    list.filterText.set('a');
    fixture.detectChanges();
    expect(grips()).toBe(3);
    list.filterText.set('mm');
    fixture.detectChanges();
    expect(grips()).toBe(0);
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

  describe('cards layout', () => {
    @Component({
      imports: [ManagerList],
      template: `
        <app-bb-manager-list
          layout="cards"
          [items]="items"
          [trackBy]="trackBy"
          [filterFn]="filterFn"
          [(selected)]="selected"
        >
          <button listTools type="button" class="tool">T</button>
          <ng-template let-item let-selecting="selecting">
            <span class="row">{{ item.name }}</span>
            @if (selecting) {
              <i class="selecting"></i>
            }
          </ng-template>
        </app-bb-manager-list>
      `,
    })
    class Host {
      items = items;
      trackBy = (i: Item) => i.id;
      filterFn = (i: Item, text: string) => i.name.includes(text);
      selected: Item[] = [];
    }

    let host: ComponentFixture<Host>;
    const el = () => host.nativeElement as HTMLElement;
    const cards = () => [...el().querySelectorAll<HTMLElement>('.bb-manager-card')];

    beforeEach(() => {
      host = TestBed.createComponent(Host);
      host.detectChanges();
    });

    it('renders a card per item and no viewport in the cards layout', () => {
      expect(cards().map((c) => c.textContent?.trim())).toEqual(['alpha', 'beta', 'gamma']);
      expect(el().querySelector('cdk-virtual-scroll-viewport')).toBeNull();
      expect(el().querySelector('.bb-manager-grid')?.getAttribute('role')).toBe('listbox');
    });

    it('selects a card on click and toggles it with Ctrl, like the list', () => {
      cards()[0].click();
      host.detectChanges();
      expect(host.componentInstance.selected.map((i) => i.id)).toEqual(['1']);
      expect(cards()[0].classList).toContain('bb-manager-card--selected');
      expect(cards()[0].getAttribute('aria-selected')).toBe('true');
      cards()[1].dispatchEvent(new MouseEvent('click', { ctrlKey: true, bubbles: true }));
      host.detectChanges();
      expect(host.componentInstance.selected.map((i) => i.id)).toEqual(['1', '2']);
    });

    it('projects the list tools next to the search', () => {
      const toolbar = el().querySelector('.bb-manager-toolbar')!;
      expect(toolbar.querySelector('input[type="search"]')).not.toBeNull();
      expect(toolbar.querySelector('.tool')).not.toBeNull();
    });

    it('passes selecting to the row template only in touch selection mode', () => {
      cards()[0].click();
      host.detectChanges();
      expect(el().querySelector('.selecting')).toBeNull();
      isTouch.set(true);
      host.detectChanges();
      expect(el().querySelectorAll('.selecting')).toHaveLength(3);
    });
  });
});
