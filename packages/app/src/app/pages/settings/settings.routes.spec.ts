import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SETTINGS_CHILD_ROUTES } from './settings.routes';

@Component({ template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class StubPage {}

describe('SETTINGS_CHILD_ROUTES', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'settings', component: StubPage, children: SETTINGS_CHILD_ROUTES }]),
      ],
    });
  });

  it('keeps the same page between the menu and a pane', async () => {
    const harness = await RouterTestingHarness.create();
    const menu = await harness.navigateByUrl('/settings', StubPage);
    const pane = await harness.navigateByUrl('/settings/general', StubPage);
    const back = await harness.navigateByUrl('/settings', StubPage);

    expect(pane).toBe(menu);
    expect(back).toBe(menu);
  });

  it('redirects the old torrent-list-grid pane', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/settings/torrent-list-grid');

    expect(TestBed.inject(Router).url).toBe('/settings/torrent-list');
  });
});
