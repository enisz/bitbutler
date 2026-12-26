import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { faPlay } from '@fortawesome/free-solid-svg-icons';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { PlatformService } from '../../services/platform.service';
import { BbActionBar } from './bb-action-bar';
import { BbAction } from './bb-action-bar.model';

@Component({
  template: `
    <app-bb-action-bar
      [actions]="actions()"
      [maxVisible]="maxVisible()"
      [spread]="spread()"
      [centered]="centered()"
    >
      <button barEnd type="button" class="end">Close</button>
    </app-bb-action-bar>
  `,
  imports: [BbActionBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {
  readonly actions = signal<BbAction[]>([]);
  readonly maxVisible = signal<number | null>(null);
  readonly spread = signal(false);
  readonly centered = signal(false);
}

describe('BbActionBar', () => {
  const isPhone = signal(false);
  let fixture: ComponentFixture<HostComponent>;
  let ran: string[];

  const action = (id: string, extra: Partial<BbAction> = {}): BbAction => ({
    id,
    labelKey: id,
    icon: faPlay,
    run: () => ran.push(id),
    ...extra,
  });

  const six = () => ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => action(id));

  const bar = () => fixture.nativeElement.querySelector('.bb-action-bar') as HTMLElement;
  const buttons = () => Array.from(bar().querySelectorAll<HTMLButtonElement>('.bb-action'));
  const ids = () => buttons().map((b) => b.dataset['actionId']);
  const menuItem = (id: string) =>
    document.querySelector<HTMLButtonElement>(`[data-menu-action-id="${id}"]`);

  const render = (actions: BbAction[]) => {
    fixture.componentInstance.actions.set(actions);
    fixture.detectChanges();
  };

  const click = (element: HTMLElement | null) => {
    element!.click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    ran = [];
    isPhone.set(false);
    TestBed.configureTestingModule({
      imports: [HostComponent, TranslateModule.forRoot()],
      providers: [{ provide: PlatformService, useValue: { isPhone } }],
    });
    fixture = TestBed.createComponent(HostComponent);
  });

  afterEach(() => {
    fixture.destroy();
    document.body.querySelectorAll('.dropdown-menu').forEach((menu) => menu.remove());
  });

  it('renders icon above label for each action', () => {
    render([action('a')]);
    const children = Array.from(buttons()[0].children).map((c) => c.tagName.toLowerCase());
    expect(children).toEqual(['fa-icon', 'span']);
    expect(buttons()[0].textContent?.trim()).toBe('a');
  });

  it('runs the action on click and not when disabled', () => {
    render([action('a'), action('b', { disabled: true })]);
    click(buttons()[0]);
    click(buttons()[1]);
    expect(ran).toEqual(['a']);
    expect(buttons()[1].disabled).toBe(true);
  });

  it('marks danger actions', () => {
    render([action('a', { danger: true })]);
    expect(buttons()[0].classList).toContain('bb-action--danger');
  });

  it('shows all actions when there is no limit', () => {
    render(six());
    expect(ids()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('on phone with 6 actions shows 3 actions plus More', () => {
    isPhone.set(true);
    render(six());
    expect(ids()).toEqual(['a', 'b', 'c', 'more']);
  });

  it('honours an explicit maxVisible', () => {
    fixture.componentInstance.maxVisible.set(3);
    render(six());
    expect(ids()).toEqual(['a', 'b', 'more']);
  });

  it('More lists the hidden actions and runs them (bottom sheet on phone)', () => {
    isPhone.set(true);
    render(six());
    click(buttons()[3]);
    expect(fixture.nativeElement.querySelector('.bb-sheet')).not.toBeNull();
    expect(
      Array.from(document.querySelectorAll<HTMLElement>('[data-menu-action-id]')).map(
        (el) => el.dataset['menuActionId'],
      ),
    ).toEqual(['d', 'e', 'f']);

    click(menuItem('e'));
    expect(ran).toEqual(['e']);
    expect(fixture.nativeElement.querySelector('.bb-sheet')).toBeNull();
  });

  it("a menu item's hint is a tooltip, not the browser's title", () => {
    render([
      action('files', {
        run: undefined,
        groups: [{ id: 'one', actions: [action('x', { disabled: true, titleKey: 'why-not' })] }],
      }),
    ]);
    click(buttons()[0]);

    expect(menuItem('x')!.hasAttribute('title')).toBe(false);
    const item = fixture.debugElement.query(By.css('[data-menu-action-id="x"]'));
    expect(item.injector.get(NgbTooltip).ngbTooltip).toBe('why-not');
  });

  it('an action with groups opens a dropup with group headers', () => {
    render([
      action('files', {
        run: undefined,
        groups: [
          { id: 'one', labelKey: 'header-one', actions: [action('x')] },
          { id: 'two', labelKey: 'header-two', actions: [action('y', { disabled: true })] },
        ],
      }),
    ]);
    click(buttons()[0]);

    const headers = Array.from(document.querySelectorAll('.bb-action-menu__header')).map((h) =>
      h.textContent?.trim(),
    );
    expect(headers).toEqual(['header-one', 'header-two']);
    expect(menuItem('y')!.disabled).toBe(true);

    click(menuItem('x'));
    expect(ran).toEqual(['x']);
  });

  it('keeps the groups of a hidden action as sections of More', () => {
    isPhone.set(true);
    const files = action('files', {
      run: undefined,
      groups: [{ id: 'g', actions: [action('x')] }],
    });
    render([action('a'), action('b'), action('c'), action('d'), files]);
    click(buttons()[3]);
    expect(menuItem('d')).not.toBeNull();
    expect(menuItem('x')).not.toBeNull();
    expect(
      Array.from(document.querySelectorAll('.bb-action-menu__header')).map((h) =>
        h.textContent?.trim(),
      ),
    ).toEqual(['files']);
  });

  it('shares the full width on a phone or when spread, not otherwise', () => {
    render(six());
    expect(bar().classList).not.toContain('bb-action-bar--spread');

    fixture.componentInstance.spread.set(true);
    fixture.detectChanges();
    expect(bar().classList).toContain('bb-action-bar--spread');
    expect(ids()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);

    fixture.componentInstance.spread.set(false);
    isPhone.set(true);
    fixture.detectChanges();
    expect(bar().classList).toContain('bb-action-bar--spread');
  });

  it('centers the actions when asked and not spread, not otherwise', () => {
    render(six());
    expect(bar().classList).not.toContain('bb-action-bar--centered');

    fixture.componentInstance.centered.set(true);
    fixture.detectChanges();
    expect(bar().classList).toContain('bb-action-bar--centered');

    isPhone.set(true);
    fixture.detectChanges();
    expect(bar().classList).not.toContain('bb-action-bar--centered');
  });

  it('projects barEnd content at the end', () => {
    render([action('a')]);
    expect(bar().lastElementChild?.querySelector('.end')).not.toBeNull();
  });
});
