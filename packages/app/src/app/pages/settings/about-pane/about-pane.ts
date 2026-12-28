import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AboutContent } from '../../../components/about/about-content';

@Component({
  selector: 'app-about-pane',
  imports: [AboutContent],
  template: ` <app-about-content [flush]="true" /> `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPane {}
