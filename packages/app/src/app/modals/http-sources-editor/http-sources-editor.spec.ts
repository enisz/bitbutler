import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { footerOrder } from '../../test-utils/footer-order';
import { HttpSourcesEditor } from './http-sources-editor';

describe('HttpSourcesEditor', () => {
  let fixture: ComponentFixture<HttpSourcesEditor>;
  const modal = { close: vi.fn(), dismiss: vi.fn() };
  const toast = { danger: vi.fn() };
  const torrents = { addWebSeeds: vi.fn(), editWebSeed: vi.fn() };

  const q = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
  const type = (value: string) => {
    fixture.componentInstance.control.setValue(value);
    fixture.componentInstance.control.markAsDirty();
    fixture.detectChanges();
  };
  const save = async () => {
    q('http-source-save').click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const open = (url: string | null = null) => {
    fixture = TestBed.createComponent(HttpSourcesEditor);
    fixture.componentRef.setInput('hash', 'h1');
    fixture.componentRef.setInput('url', url);
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    torrents.addWebSeeds.mockResolvedValue(undefined);
    torrents.editWebSeed.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [HttpSourcesEditor, TranslateModule.forRoot()],
      providers: [
        { provide: NgbActiveModal, useValue: modal },
        { provide: ToastService, useValue: toast },
        { provide: QbService, useValue: { torrents } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('srv') } },
      ],
    });
  });

  it('adds the addresses without empty lines, spaces and duplicates', async () => {
    open();
    type(' http://a.example/ \n\nhttp://b.example/\r\nhttp://a.example/\n');
    await save();
    expect(torrents.addWebSeeds).toHaveBeenCalledWith(
      'srv',
      'h1',
      ['http://a.example/', 'http://b.example/'],
      { suppressErrors: true },
    );
    expect(modal.close).toHaveBeenCalled();
  });

  it('names the first wrong line, only once a save was tried', async () => {
    open();
    type('http://a.example/\n\nb.example/x');
    expect(q('http-source-error').textContent?.trim()).toBe('');

    await save();
    expect(q('http-source-error').textContent).toContain('error.line');
    expect(torrents.addWebSeeds).not.toHaveBeenCalled();

    type('http://a.example/');
    expect(q('http-source-error').textContent?.trim()).toBe('');
  });

  it('cannot add nothing', () => {
    open();
    type(' \n ');
    expect(q('http-source-save').disabled).toBe(true);
  });

  it('edits one address, and only when it changed', async () => {
    open('http://a.example/');
    expect(q('http-source-save').disabled).toBe(true);
    type('http://b.example/');
    await save();
    expect(torrents.editWebSeed).toHaveBeenCalledWith(
      'srv',
      'h1',
      'http://a.example/',
      'http://b.example/',
      { suppressErrors: true },
    );
    expect(modal.close).toHaveBeenCalled();
  });

  it('stays open with the text when the save fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    torrents.addWebSeeds.mockRejectedValue(new Error('<b>refused</b>'));
    open();
    type('http://a.example/');
    await save();
    expect(toast.danger).toHaveBeenCalledWith(
      '&lt;b&gt;refused&lt;/b&gt;',
      'components.modals.http-sources-editor.toast.add-failed-title',
    );
    expect(modal.close).not.toHaveBeenCalled();
    expect(fixture.componentInstance.control.value).toBe('http://a.example/');
    expect(q('http-source-save').disabled).toBe(false);
  });

  it('cannot be closed while it saves', async () => {
    let done!: () => void;
    torrents.addWebSeeds.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
    open();
    type('http://a.example/');
    q('http-source-save').click();
    expect(fixture.componentInstance.isBusy()).toBe(true);
    done();
    await fixture.whenStable();
    expect(fixture.componentInstance.isBusy()).toBe(false);
  });

  it('has Cancel first and the action last', () => {
    open();
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
  });
});
