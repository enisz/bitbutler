import { Injectable, signal } from '@angular/core';
import { MainView } from '../models/main-view.model';

/** The last open view of the main page, for the pages that lead back to it. */
@Injectable({ providedIn: 'root' })
export class MainViewService {
  public readonly last = signal<MainView>('torrent-list');
}
