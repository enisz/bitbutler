import { Injectable, Pipe, PipeTransform, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { formatBytes } from './format-bytes';

@Injectable({ providedIn: 'root' })
@Pipe({
  name: 'speedLimit',
  standalone: true,
})
export class SpeedLimitPipe implements PipeTransform {
  private readonly translateService = inject(TranslateService);

  transform(limit: number): string {
    return limit <= 0
      ? this.translateService.instant('general.limit.no-limit')
      : formatBytes(limit) + '/s';
  }
}
