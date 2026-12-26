import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AboutContent } from '../../../components/about/about-content';
import { AboutLinks } from '../../../components/about/about-links';

@Component({
  selector: 'app-about-pane',
  imports: [AboutContent, AboutLinks],
  template: `
    <app-about-content [flush]="true" />
    <app-about-links class="mt-3" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPane {}
