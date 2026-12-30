import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { ServerStoreService } from '../../../services/server-store.service';
import { GeneralLog } from './general-log/general-log';
import { PeerLog } from './peer-log/peer-log';
import { ServerLog } from './server-log';

@Component({ selector: 'app-general-log', template: '{{ serverId() }}' })
class GeneralStub {
  readonly serverId = input<string | null>();
}

@Component({ selector: 'app-peer-log', template: '{{ serverId() }}' })
class PeersStub {
  readonly serverId = input<string | null>();
}

describe('ServerLog', () => {
  let fixture: ComponentFixture<ServerLog>;
  const events = new Subject<unknown>();
  const router = { url: '', events };
  const serverId = signal<string | null>('a');
  const signedIn = signal(true);

  const el = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;
  /** The servers that the general and the peer log follow. */
  const followed = () => {
    fixture.detectChanges();
    return ['app-general-log', 'app-peer-log'].map((name) => el(name).textContent);
  };
  const navigate = (url: string) => {
    router.url = url;
    events.next(new NavigationEnd(1, url, url));
  };

  beforeEach(() => {
    router.url = '/pages/settings/server-log';
    serverId.set('a');
    signedIn.set(true);
    TestBed.configureTestingModule({
      imports: [ServerLog],
      providers: [
        provideTranslateService(),
        { provide: Router, useValue: router },
        { provide: ServerStoreService, useValue: { signedIn, currentServerId: serverId } },
      ],
    });
    TestBed.overrideComponent(ServerLog, {
      remove: { imports: [GeneralLog, PeerLog] },
      add: { imports: [GeneralStub, PeersStub] },
    });
    fixture = TestBed.createComponent(ServerLog);
  });

  it('follows only the log of the visible tab', () => {
    expect(followed()).toEqual(['a', '']);
    expect(el('app-peer-log').hidden).toBe(true);
    el('[data-testid=log-tab-peers]').click();
    expect(followed()).toEqual(['', 'a']);
    expect(el('app-peer-log').hidden).toBe(false);
    expect(el('app-general-log').hidden).toBe(true);
  });

  it('follows no log while the pane is off screen', () => {
    navigate('/pages/settings/tags');
    expect(followed()).toEqual(['', '']);
    navigate('/pages/settings/server-log');
    expect(followed()).toEqual(['a', '']);
  });

  it('follows the current server, and none without a session', () => {
    serverId.set('b');
    expect(followed()).toEqual(['b', '']);
    signedIn.set(false);
    expect(followed()).toEqual(['', '']);
  });
});
