import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import type { RssFeed } from '../../models/rss.model';
import { RssStoreService } from '../../services/rss-store.service';
import { footerOrder } from '../../test-utils/footer-order';
import { RssFeedEditor } from './rss-feed-editor';

const feed: RssFeed = {
  path: 'A',
  name: 'A',
  url: 'https://a.example/',
  isLoading: false,
  hasError: false,
};

describe('RssFeedEditor', () => {
  let fixture: ComponentFixture<RssFeedEditor>;
  const modal = { close: vi.fn(), dismiss: vi.fn() };
  const store = { feeds: signal([feed]), addFeed: vi.fn(), renameFeed: vi.fn() };
  const q = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
  const open = (value: RssFeed | null = null) => {
    fixture = TestBed.createComponent(RssFeedEditor);
    fixture.componentRef.setInput('feed', value);
    fixture.detectChanges();
  };
  const save = async (value: { url?: string; name?: string }) => {
    fixture.componentInstance.form.patchValue(value);
    fixture.detectChanges();
    q('rss-feed-save').click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    store.addFeed.mockResolvedValue(true);
    store.renameFeed.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [RssFeedEditor],
      providers: [
        { provide: NgbActiveModal, useValue: modal },
        { provide: RssStoreService, useValue: store },
      ],
    });
  });

  it('adds a feed', async () => {
    open();
    expect(q('rss-feed-save').disabled).toBe(true);
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
    await save({ url: ' https://b.example/rss ' });
    expect(store.addFeed).toHaveBeenCalledWith('https://b.example/rss', '');
    expect(modal.close).toHaveBeenCalled();
  });

  it('refuses what is not an address and a feed that is there', async () => {
    open();
    await save({ url: 'b.example' });
    expect(q('rss-feed-error').textContent).toContain('error.invalid');
    await save({ url: 'https://a.example/' });
    expect(q('rss-feed-error').textContent).toContain('error.present');
    expect(store.addFeed).not.toHaveBeenCalled();
  });

  it('stays open when the server refuses it', async () => {
    store.addFeed.mockResolvedValue(false);
    open();
    await save({ url: 'https://b.example/' });
    expect(modal.close).not.toHaveBeenCalled();
    expect(q('rss-feed-save').disabled).toBe(false);
  });

  it('renames a feed', async () => {
    open(feed);
    expect(q('rss-feed-save').disabled).toBe(true);
    await save({ name: 'B' });
    expect(store.renameFeed).toHaveBeenCalledWith(feed, 'B');
  });
});
