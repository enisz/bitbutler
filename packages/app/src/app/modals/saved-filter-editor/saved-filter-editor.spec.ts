import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { SavedFilter, SavedFilterContent } from '../../models/saved-filter.model';
import { SavedFiltersService } from '../../services/saved-filters.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { SavedFilterEditor } from './saved-filter-editor';

describe('SavedFilterEditor', () => {
  let fixture: ComponentFixture<SavedFilterEditor>;
  const content = {
    search: 'ubuntu',
    statusKeys: [],
    trackers: [],
    savePaths: [],
    categories: [],
    tags: [],
    special: null,
    added: null,
    sort: { key: 'name', desc: false },
    group: null,
  } satisfies SavedFilterContent;
  const current = signal<SavedFilterContent>(content);
  const saved = {
    current,
    nameTaken: vi.fn((name: string, except?: string) => name === 'Films' && except !== 'a'),
    save: vi.fn(),
    rename: vi.fn(),
  };
  const currentServerId = signal('s1');
  const close = vi.fn();
  const danger = vi.fn();
  const q = <T extends HTMLElement>(selector: string) =>
    fixture.nativeElement.querySelector(selector) as T;
  const button = () => q<HTMLButtonElement>('[data-testid="saved-filter-save"]');

  const create = async (filter?: Partial<SavedFilter>) => {
    fixture = TestBed.createComponent(SavedFilterEditor);
    if (filter) fixture.componentRef.setInput('filter', filter);
    await fixture.whenStable();
  };
  const type = async (name: string) => {
    q<HTMLInputElement>('input').value = name;
    q('input').dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    current.set(content);
    currentServerId.set('s1');
    saved.save.mockResolvedValue(undefined);
    saved.rename.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: SavedFiltersService, useValue: saved },
        { provide: ServerStoreService, useValue: { currentServerId } },
        { provide: NgbActiveModal, useValue: { close, dismiss: vi.fn() } },
        { provide: ToastService, useValue: { danger } },
      ],
    });
  });

  it('lists what it saves, and saves that even if the list changes meanwhile', async () => {
    await create();
    const rows = q('[data-testid="saved-filter-summary"]').textContent!;
    expect(rows).toContain('ubuntu');
    expect(rows).toContain('label.sort');
    expect(rows).not.toContain('label.category');

    current.set({ ...content, search: 'debian' });
    currentServerId.set('s2');
    await type('Mine');
    button().click();
    await fixture.whenStable();
    expect(saved.save).toHaveBeenCalledWith('Mine', content, 's1');
    expect(close).toHaveBeenCalled();
  });

  it('needs a name that is not in use', async () => {
    await create();
    expect(button().disabled).toBe(true);
    await type('  ');
    expect(button().disabled).toBe(true);
    await type('Films');
    expect(button().disabled).toBe(true);
    expect(q('.invalid-feedback').textContent).toContain('name-taken');
    await fixture.componentInstance.save();
    expect(saved.save).not.toHaveBeenCalled();
    await type('Films 2');
    expect(button().disabled).toBe(false);
  });

  it('renames without listing the content', async () => {
    await create({ id: 'a', name: 'Films' });
    expect(q<HTMLInputElement>('input').value).toBe('Films');
    expect(q('[data-testid="saved-filter-summary"]')).toBeNull();
    expect(button().disabled).toBe(false);
    await type('Movies');
    button().click();
    await fixture.whenStable();
    expect(saved.rename).toHaveBeenCalledWith('a', 'Movies', 's1');
  });

  it('stays open when saving fails', async () => {
    saved.save.mockRejectedValue(new Error('disk full'));
    await create();
    await type('Mine');
    button().click();
    await fixture.whenStable();
    expect(danger).toHaveBeenCalledWith('disk full', expect.stringContaining('save-failed'));
    expect(close).not.toHaveBeenCalled();
    expect(button().disabled).toBe(false);
  });
});
