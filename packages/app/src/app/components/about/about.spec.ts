import { VERSION } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ElectronService } from '../../services/electron.service';
import { PlatformService } from '../../services/platform.service';
import { About } from './about';
import { AboutContent } from './about-content';

describe('About', () => {
  let component: About;
  let fixture: ComponentFixture<About>;
  let mockElectronService: Partial<ElectronService>;

  beforeEach(async () => {
    mockElectronService = {
      getBitButlerVersion: vi.fn().mockReturnValue('1.2.3'),
      getBitButlerReleaseDate: vi.fn().mockReturnValue(null),
      openExternalUrl: vi.fn(),
      goToRelease: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [About],
      providers: [NgbActiveModal, { provide: ElectronService, useValue: mockElectronService }],
    }).compileComponents();

    fixture = TestBed.createComponent(About);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the version from electronService', () => {
    expect(fixture.nativeElement.querySelector('.bb-about__version').textContent).toContain(
      'v1.2.3',
    );
  });

  it('shows the installed versions of the tech stack', () => {
    const values = [...fixture.nativeElement.querySelectorAll('.bb-row__value-sub')].map(
      (e: HTMLElement) => e.textContent!.trim(),
    );
    expect(values).toContain(`v${VERSION.full}`);
    expect(values).toHaveLength(5);
    for (const value of values) expect(value).toMatch(/^v\d+\.\d+\.\d+/);
  });

  it.each([
    ['desktop', ['Angular', 'Electron', 'SQLite', 'ag-Grid', 'TypeScript']],
    ['mobile', ['Angular', 'Capacitor', 'ag-Grid', 'TypeScript']],
  ])('lists what the %s app is built with', (platform, names) => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: ElectronService, useValue: mockElectronService },
        { provide: PlatformService, useValue: { platform } },
      ],
    });
    const content = TestBed.createComponent(AboutContent).componentInstance;
    expect(content.techStack.map((item) => item.name)).toEqual(names);
  });

  it('opens the release page from the version', () => {
    fixture.nativeElement.querySelector('.bb-about__version').click();
    expect(mockElectronService.goToRelease).toHaveBeenCalled();
  });

  it.each([
    ['about-link-source', 'https://github.com/enisz/bitbutler'],
    ['about-link-author', 'https://github.com/enisz'],
  ])('opens %s from its row in the links card', (testId, url) => {
    fixture.nativeElement.querySelector(`[data-testid="${testId}"]`).click();
    expect(mockElectronService.openExternalUrl).toHaveBeenCalledWith(url);
  });

  // The links sit in the body as a card: the footer keeps only the close button.
  it('has only the close button in the footer', () => {
    const footer: HTMLElement = fixture.nativeElement.querySelector('.modal-footer');
    expect(footer.querySelectorAll('button').length).toBe(1);
  });
});
