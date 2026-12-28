import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { faLanguage } from '@fortawesome/free-solid-svg-icons';
import { TranslateModule } from '@ngx-translate/core';
import { BbQuickSetting } from './bb-quick-setting';

@Component({
  template: `
    <app-bb-quick-setting
      tooltipKey="quick.language"
      [icon]="icon"
      [options]="options"
      [value]="value()"
      [optionIcon]="flag"
      (valueChange)="chosen.push($event)"
    />
    <ng-template #flag let-option
      ><span class="flag" [attr.data-v]="option.value"></span
    ></ng-template>
  `,
  imports: [BbQuickSetting],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {
  readonly icon = faLanguage;
  readonly options = [
    { value: 'us', label: 'English' },
    { value: 'hu', label: 'Magyar' },
  ];
  readonly value = signal('hu');
  readonly chosen: (string | undefined)[] = [];
}

describe('BbQuickSetting', () => {
  let fixture: ComponentFixture<HostComponent>;

  const items = () => Array.from(document.querySelectorAll<HTMLButtonElement>('.dropdown-item'));

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent, TranslateModule.forRoot()] });
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.bb-quick-setting') as HTMLButtonElement).click();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    document.body.querySelectorAll('.dropdown-menu').forEach((menu) => menu.remove());
  });

  it('labels the icon button with the translation key', () => {
    const button = fixture.nativeElement.querySelector('.bb-quick-setting');
    expect(button.getAttribute('aria-label')).toBe('quick.language');
  });

  it('lists the options with their icon template', () => {
    expect(items().map((i) => i.textContent?.trim())).toEqual(['English', 'Magyar']);
    expect(document.querySelectorAll('.dropdown-item .flag[data-v="us"]')).toHaveLength(1);
  });

  it('marks the current value active', () => {
    expect(items().map((i) => i.classList.contains('active'))).toEqual([false, true]);
  });

  it('emits the chosen value', () => {
    items()[0].click();
    expect(fixture.componentInstance.chosen).toEqual(['us']);
  });
});
