import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { footerOrder } from '../../test-utils/footer-order';
import { RenameFile } from './rename-file';

describe('RenameFile', () => {
  let fixture: ComponentFixture<RenameFile>;
  let modal: { close: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn> };

  const q = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;
  const type = (value: string) => {
    fixture.componentInstance.control.setValue(value);
    fixture.componentInstance.control.markAsDirty();
    fixture.detectChanges();
  };

  beforeEach(() => {
    modal = { close: vi.fn(), dismiss: vi.fn() };
    TestBed.configureTestingModule({
      imports: [RenameFile, TranslateModule.forRoot()],
      providers: [{ provide: NgbActiveModal, useValue: modal }],
    });
    fixture = TestBed.createComponent(RenameFile);
    fixture.componentRef.setInput('name', 'movie.mkv');
    fixture.componentRef.setInput('siblingNames', ['movie.nfo']);
    fixture.detectChanges();
  });

  it('starts with the current name and cannot save it unchanged', () => {
    expect(fixture.componentInstance.control.value).toBe('movie.mkv');
    expect(q('rename-save')!.disabled).toBe(true);
  });

  it('closes with the trimmed new name', () => {
    type('  film.mkv ');
    q('rename-save')!.click();
    expect(modal.close).toHaveBeenCalledWith('film.mkv');
  });

  it.each([
    ['', 'components.bb-file-tree.validation.required'],
    ['a/b.mkv', 'components.bb-file-tree.validation.pattern'],
    ['movie.nfo', 'components.bb-file-tree.validation.taken'],
  ])('rejects %j', (value, key) => {
    type(value);
    expect(q('rename-save')!.disabled).toBe(true);
    expect(q('rename-error')!.textContent).toContain(key);
  });

  it('puts Cancel first and the main action last in the footer', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
  });
});
