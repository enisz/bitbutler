import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { ShareLimitValue } from '../../../components/share-limit/share-limit';
import { TransferLimitValue } from '../../../components/transfer-limit/transfer-limit';
import { AddTorrentFormGroup, RootFolderMode } from '../../../models/add-torrent.model';
import { AddTorrentOptions } from './options';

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

describe('AddTorrentOptions', () => {
  let component: AddTorrentOptions;
  let fixture: ComponentFixture<AddTorrentOptions>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddTorrentOptions],
    }).compileComponents();

    fixture = TestBed.createComponent(AddTorrentOptions);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('form', createForm());
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should wrap the root folder field and the switches in separate fieldsets', () => {
    const fieldsets: NodeListOf<HTMLElement> =
      fixture.nativeElement.querySelectorAll('app-bb-section-card');

    expect(fieldsets.length).toBe(2);
    expect(fieldsets[0].querySelector('#root_folder')).toBeTruthy();
    expect(fieldsets[1].querySelectorAll('.bb-option').length).toBe(5);
  });

  it('should show a popover for the root folder field, the skip hash checking warning, and the first/last piece priority switch', () => {
    expect(fixture.nativeElement.querySelectorAll('bb-popover').length).toBe(3);
  });

  describe('root folder field', () => {
    it('should render option cards with the popover next to the section title', () => {
      const group: HTMLElement = fixture.nativeElement.querySelector('#root_folder');

      expect(group.classList).toContain('bb-radio-group--cards');
      expect(fixture.nativeElement.querySelector('.col-1')).toBeNull();
      expect(
        fixture.nativeElement.querySelector('app-bb-section-card > header bb-popover'),
      ).toBeTruthy();
    });

    it('should offer the three root folder modes and write the chosen one to the form', () => {
      const radios: HTMLInputElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('#root_folder input'),
      );

      expect(radios).toHaveLength(3);
      radios[2].click();

      expect(component.form().controls.root_folder.value).toBe('false');
    });
  });

  it('should toggle skip_checking via the form', () => {
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector('#skip_checking');
    checkbox.click();
    fixture.detectChanges();

    expect(component.form().controls.skip_checking.value).toBe(true);
  });

  it('should toggle paused via the form', () => {
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector('#paused');
    checkbox.click();
    fixture.detectChanges();

    expect(component.form().controls.paused.value).toBe(true);
  });

  it('should toggle autoTMM via the form', () => {
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector('#autoTMM');
    checkbox.click();
    fixture.detectChanges();

    expect(component.form().controls.autoTMM.value).toBe(true);
  });

  it('should toggle sequentialDownload via the form', () => {
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector('#sequentialDownload');
    checkbox.click();
    fixture.detectChanges();

    expect(component.form().controls.sequentialDownload.value).toBe(true);
  });

  it('should toggle firstLastPiecePrio via the form', () => {
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector('#firstLastPiecePrio');
    checkbox.click();
    fixture.detectChanges();

    expect(component.form().controls.firstLastPiecePrio.value).toBe(true);
  });
});
