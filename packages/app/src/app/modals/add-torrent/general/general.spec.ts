import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { of } from 'rxjs';
import { ShareLimitValue } from '../../../components/share-limit/share-limit';
import { TransferLimitValue } from '../../../components/transfer-limit/transfer-limit';
import { AddTorrentFormGroup, RootFolderMode } from '../../../models/add-torrent.model';
import { DEFAULT_GENERAL_SETTINGS } from '../../../models/general-settings.model';
import { GeneralSettingsService } from '../../../services/general-settings.service';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { AddTorrentGeneral } from './general';

function createForm(): AddTorrentFormGroup {
  return new FormGroup({
    fileGroup: new FormGroup({
      file: new FormControl<string>('', { nonNullable: true }),
      rename: new FormControl<string | null>(null),
    }),
    linkGroup: new FormGroup({
      magnetLinks: new FormControl<string>('', { nonNullable: true }),
      rename: new FormControl<string | null>(null),
    }),
    folderGroup: new FormGroup({
      folder: new FormControl<string>('', { nonNullable: true }),
      recursive: new FormControl<boolean>(false, { nonNullable: true }),
    }),
    savepath: new FormControl<string | null>(null),
    paused: new FormControl<boolean>(false, { nonNullable: true }),
    category: new FormControl<string | null>(null),
    root_folder: new FormControl<RootFolderMode>('unset', { nonNullable: true }),
    tags: new FormControl<string[] | null>(null),
    skip_checking: new FormControl<boolean>(false, { nonNullable: true }),
    sequentialDownload: new FormControl<boolean>(false, { nonNullable: true }),
    firstLastPiecePrio: new FormControl<boolean>(false, { nonNullable: true }),
    transferRateLimits: new FormControl<TransferLimitValue | null>(null),
    shareLimits: new FormControl<ShareLimitValue | null>(null),
    autoTMM: new FormControl<boolean>(false, { nonNullable: true }),
  });
}

describe('AddTorrentGeneral', () => {
  let component: AddTorrentGeneral;
  let fixture: ComponentFixture<AddTorrentGeneral>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddTorrentGeneral],
      providers: [
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
        { provide: TorrentStoreService, useValue: { torrentsArray: signal([]) } },
        {
          provide: GeneralSettingsService,
          useValue: {
            load: vi.fn().mockResolvedValue({}),
            asObservable: vi.fn().mockReturnValue(of(DEFAULT_GENERAL_SETTINGS)),
          },
        },
        {
          provide: QbService,
          useValue: {
            app: {
              preferences: vi.fn().mockResolvedValue({ save_path: '/downloads' }),
            },
            torrents: {
              categories: vi.fn().mockResolvedValue({}),
              createCategory: vi.fn().mockResolvedValue(undefined),
              tags: vi.fn().mockResolvedValue([]),
              createTags: vi.fn().mockResolvedValue(undefined),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AddTorrentGeneral);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('form', createForm());
    fixture.componentRef.setInput('inputMode', 'file');
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // A phone has no folders of its own to scan: only a file or a link there.
  describe('input modes by platform', () => {
    const render = (localFileSystem: boolean) => {
      vi.spyOn(TestBed.inject(PlatformService), 'can').mockImplementation(
        (capability) => capability !== 'localFileSystem' || localFileSystem,
      );
      const f = TestBed.createComponent(AddTorrentGeneral);
      f.componentRef.setInput('form', createForm());
      f.componentRef.setInput('inputMode', 'file');
      f.detectChanges();
      return f.nativeElement as HTMLElement;
    };
    const values = (root: HTMLElement) =>
      [...root.querySelectorAll('.bb-input-mode app-bb-radio')].map((r) =>
        r.querySelector('.bb-radio__label')!.textContent!.trim().split('.').pop(),
      );

    it('offers a folder on a desktop', () => {
      const root = render(true);
      expect(values(root)).toEqual(['file', 'link', 'folder']);
      expect(root.querySelector('.bb-input-mode')!.textContent).toContain(
        'components.add-torrent.input-mode.sub.file',
      );
    });

    it('offers only a file or a link on a phone, from this device', () => {
      const root = render(false);
      expect(values(root)).toEqual(['file', 'link']);
      expect(root.querySelector('.bb-input-mode')!.textContent).toContain(
        'components.add-torrent.input-mode.sub.file-device',
      );
    });
  });

  it('should show the file picker in file mode', () => {
    expect(fixture.nativeElement.querySelector('#file_browser')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#magnet_links')).toBeFalsy();
  });

  it('should show the magnet links textarea in link mode', () => {
    fixture.componentRef.setInput('inputMode', 'link');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#magnet_links')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#file_browser')).toBeFalsy();
  });

  it('should emit inputModeChange when the link toggle is selected', () => {
    const emitSpy = vi.spyOn(component.inputModeChange, 'emit');

    const linkRadio: HTMLInputElement =
      fixture.nativeElement.querySelectorAll('.bb-input-mode input')[1];
    linkRadio.click();

    expect(emitSpy).toHaveBeenCalledWith('link');
  });

  it('should emit fileSelected when the file input changes', () => {
    const emitSpy = vi.spyOn(component.fileSelected, 'emit');

    const fileInput: HTMLInputElement = fixture.nativeElement.querySelector('input[type="file"]');
    const event = new Event('change');
    fileInput.dispatchEvent(event);

    expect(emitSpy).toHaveBeenCalledWith(event);
  });

  it('should bind the rename field to the form', () => {
    const renameInput: HTMLInputElement = fixture.nativeElement.querySelector('#rename');
    renameInput.value = 'my-torrent';
    renameInput.dispatchEvent(new Event('input'));

    expect(component.form().controls.fileGroup.controls.rename.value).toBe('my-torrent');
  });

  describe('ensureCategoryExists', () => {
    it('should delegate to the nested CategorySelect and return true for an empty category', async () => {
      expect(await component.ensureCategoryExists()).toBe(true);
    });
  });

  describe('defaultSavePath', () => {
    it('should resolve to the preferences save_path after construction', async () => {
      await fixture.whenStable();
      expect(component.defaultSavePath()).toBe('/downloads');
    });
  });

  describe('size field', () => {
    const text = (selector: string) =>
      (fixture.nativeElement.querySelector(selector) as HTMLElement).textContent!.trim();

    it('should show the selected file size in file mode', () => {
      fixture.componentRef.setInput('fileStats', { totalSize: 1000, selectedSize: 500 });
      fixture.detectChanges();

      expect(text('.bb-size-value')).toBe('500 B');
    });

    it('should show a dash in file mode before any file is loaded', () => {
      expect(text('.bb-size-value')).toBe('-');
    });

    it('should show a dash in link mode', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      fixture.detectChanges();

      expect(text('.bb-size-value')).toBe('-');
    });

    it('should show the folder picker selected total size in folder mode', () => {
      fixture.componentRef.setInput('inputMode', 'folder');
      fixture.detectChanges();

      const picker = component['folderPicker']() as any;
      picker.rows.set([
        {
          path: '/downloads/a.torrent',
          relativePath: 'a.torrent',
          name: 'A',
          size: 500,
          fileCount: 1,
          folderCount: 0,
          state: 'new',
          hash: 'a-hash',
        },
        {
          path: '/downloads/b.torrent',
          relativePath: 'b.torrent',
          name: 'B',
          size: 250,
          fileCount: 1,
          folderCount: 0,
          state: 'new',
          hash: 'b-hash',
        },
      ]);
      picker.selectedPaths.set(new Set(['/downloads/a.torrent', '/downloads/b.torrent']));
      fixture.detectChanges();

      expect(text('.bb-size-value')).toBe('750 B');
    });

    it('should always show the free-space field regardless of input mode', () => {
      fixture.componentRef.setInput('freeSpace', 2000);
      fixture.componentRef.setInput('inputMode', 'link');
      fixture.detectChanges();

      expect(component.freeSpace()).toBe(2000);
      expect(text('.bb-free-value')).toBe('components.add-torrent.add-form.free-space-value');
    });
  });

  describe('fieldset layout', () => {
    it('should render the Input and Torrent fieldsets with their legends', () => {
      const legends: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll(
        'app-bb-section-card .bb-section-card__title',
      );

      expect(legends.length).toBe(2);
      expect(legends[0].textContent).toContain('components.add-torrent.label.input');
      expect(legends[1].textContent).toContain('components.add-torrent.label.torrent');
    });

    it('should render the input mode as option cards and show a popover beside it', () => {
      const toggle: HTMLElement = fixture.nativeElement.querySelector('.bb-input-mode');

      expect(toggle.classList.contains('bb-radio-group--cards')).toBe(true);

      // 6 popovers defined directly in general.html (input-mode, file/links, name, size,
      // free-space, save-path) plus 1 each from the nested category/tag select components.
      expect(fixture.nativeElement.querySelectorAll('bb-popover').length).toBe(8);
    });

    it('should keep every help popover next to a label or title, not in a column of its own', () => {
      const popovers: HTMLElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('bb-popover'),
      );

      expect(fixture.nativeElement.querySelectorAll('.col-1, .col-11').length).toBe(0);
      for (const popover of popovers) {
        expect(popover.closest('label, app-bb-section-card > header, .bb-size-line')).toBeTruthy();
      }
    });

    it('should render one titled card per input mode, with no icons', () => {
      const toggle: HTMLElement = fixture.nativeElement.querySelector('.bb-input-mode');
      const labels: HTMLElement[] = Array.from(toggle.querySelectorAll('.bb-radio__label'));

      expect(labels.length).toBe(3);
      expect(toggle.querySelectorAll('bb-btn-content, fa-icon').length).toBe(0);
      expect(labels.map((label) => label.textContent?.trim())).toEqual([
        'components.add-torrent.input-mode.file',
        'components.add-torrent.input-mode.link',
        'components.add-torrent.input-mode.folder',
      ]);
    });

    it('should give the folder picker the full row width with no adjacent popover', () => {
      fixture.componentRef.setInput('inputMode', 'folder');
      fixture.detectChanges();

      const picker: HTMLElement = fixture.nativeElement.querySelector(
        'app-add-torrent-folder-picker',
      );
      expect(picker.parentElement?.classList.contains('col-12')).toBe(true);

      // In folder mode the "Torrent" fieldset's rename/name-popover never renders (guarded by
      // `inputMode() !== 'folder'`), but the size/free-space popovers now render unconditionally,
      // so 4 direct popovers remain (input-mode, size, free-space, save-path) - the removed
      // folder popover is not one of them - plus 1 each from the nested category/tag select
      // components. The folder picker's own "recursive" toggle no longer uses a popover (it has
      // an inline sub-label instead), so no extra popover comes from it.
      expect(fixture.nativeElement.querySelectorAll('bb-popover').length).toBe(6);
    });
  });

  describe('rename validation feedback', () => {
    it('should show the pattern message when the fileGroup rename control has a pattern error', () => {
      component.form().controls.fileGroup.controls.rename.setErrors({ pattern: true });
      component.form().controls.fileGroup.controls.rename.markAsDirty();
      fixture.detectChanges();

      const messages: NodeListOf<HTMLElement> =
        fixture.nativeElement.querySelectorAll('.invalid-feedback');

      expect(messages.length).toBe(1);
      expect(messages[0].textContent).toContain('general.form.feedback.pattern');
    });

    it('should not show any validation message when the fileGroup rename control is valid', () => {
      expect(fixture.nativeElement.querySelectorAll('.invalid-feedback').length).toBe(0);
    });

    it('should show the pattern message when the linkGroup rename control has a pattern error', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      fixture.detectChanges();

      component.form().controls.linkGroup.controls.rename.setErrors({ pattern: true });
      component.form().controls.linkGroup.controls.rename.markAsDirty();
      fixture.detectChanges();

      const messages: NodeListOf<HTMLElement> =
        fixture.nativeElement.querySelectorAll('.invalid-feedback');

      expect(messages.length).toBe(1);
      expect(messages[0].textContent).toContain('general.form.feedback.pattern');
    });

    it('should show the pattern message when the rename control is touched but not dirty', () => {
      component.form().controls.fileGroup.controls.rename.setErrors({ pattern: true });
      component.form().controls.fileGroup.controls.rename.markAsTouched();
      fixture.detectChanges();

      const messages: NodeListOf<HTMLElement> =
        fixture.nativeElement.querySelectorAll('.invalid-feedback');

      expect(messages.length).toBe(1);
      expect(messages[0].textContent).toContain('general.form.feedback.pattern');
    });
  });

  describe('link counter', () => {
    it('should show "no links" before the textarea is touched', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      fixture.detectChanges();

      const counter: HTMLElement = fixture.nativeElement.querySelector('.link-count-summary');
      expect(counter.textContent).toContain('components.add-torrent.add-form.no-links');
    });

    it('should count non-empty lines as links when the textarea changes', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      fixture.detectChanges();

      const textarea: HTMLTextAreaElement = fixture.nativeElement.querySelector('#magnet_links');
      textarea.value = 'magnet:?xt=urn:btih:aaa\nmagnet:?xt=urn:btih:bbb\n';
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const counter: HTMLElement = fixture.nativeElement.querySelector('.link-count-summary');
      expect(counter.textContent).toContain('components.add-torrent.add-form.link-count');
      expect(component.linkCount()).toBe(2);
    });

    it('should ignore blank lines when counting links', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      fixture.detectChanges();

      const textarea: HTMLTextAreaElement = fixture.nativeElement.querySelector('#magnet_links');
      textarea.value = 'magnet:?xt=urn:btih:aaa\n\n   \nmagnet:?xt=urn:btih:bbb';
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(component.linkCount()).toBe(2);
    });

    it('should go back to "no links" when the textarea is cleared', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      fixture.detectChanges();

      const textarea: HTMLTextAreaElement = fixture.nativeElement.querySelector('#magnet_links');
      textarea.value = 'magnet:?xt=urn:btih:aaa';
      textarea.dispatchEvent(new Event('input'));
      textarea.value = '';
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const counter: HTMLElement = fixture.nativeElement.querySelector('.link-count-summary');
      expect(counter.textContent).toContain('components.add-torrent.add-form.no-links');
    });
  });

  it('should show the folder picker in folder mode', () => {
    fixture.componentRef.setInput('inputMode', 'folder');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-add-torrent-folder-picker')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#file_browser')).toBeFalsy();
    expect(fixture.nativeElement.querySelector('#magnet_links')).toBeFalsy();
  });

  it('should hide the rename input in folder mode', () => {
    fixture.componentRef.setInput('inputMode', 'folder');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#rename')).toBeFalsy();
  });

  it('should emit inputModeChange(folder) when the folder toggle is selected', () => {
    const emitSpy = vi.spyOn(component.inputModeChange, 'emit');

    const folderRadio: HTMLInputElement =
      fixture.nativeElement.querySelectorAll('.bb-input-mode input')[2];
    folderRadio.click();

    expect(emitSpy).toHaveBeenCalledWith('folder');
  });

  describe('getSelectedFolderEntries', () => {
    it('should return an empty array when the folder picker has not rendered yet', () => {
      expect(component.getSelectedFolderEntries()).toEqual([]);
    });

    it('should delegate to the folder picker once in folder mode', () => {
      fixture.componentRef.setInput('inputMode', 'folder');
      fixture.detectChanges();

      const entry = {
        path: '/downloads/a.torrent',
        relativePath: 'a.torrent',
        name: 'A',
        size: 1,
        fileCount: 1,
        folderCount: 0,
        state: 'new' as const,
        hash: 'abc',
      };
      (component['folderPicker']() as any).selectedEntries = () => [entry];

      expect(component.getSelectedFolderEntries()).toEqual([entry]);
    });
  });

  it('shows size and free space as one text line', () => {
    fixture.componentRef.setInput('fileStats', { totalSize: 4096, selectedSize: 2048 });
    fixture.componentRef.setInput('freeSpace', 1048576);
    fixture.detectChanges();

    const line = fixture.nativeElement.querySelector('.bb-size-line') as HTMLElement;
    expect(line.textContent).toContain('2 KB');
    expect(line.textContent).toContain('·');
    expect(line.textContent).toContain('components.add-torrent.add-form.free-space-value');
    expect(fixture.nativeElement.querySelector('#torrent_size')).toBeNull();
    expect(fixture.nativeElement.querySelector('#free_space')).toBeNull();
  });
});
