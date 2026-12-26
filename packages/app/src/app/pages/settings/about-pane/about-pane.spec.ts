import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ElectronService } from '../../../services/electron.service';
import { AboutPane } from './about-pane';

describe('AboutPane', () => {
  let fixture: ComponentFixture<AboutPane>;
  const openExternalUrl = vi.fn();
  const root = () => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    openExternalUrl.mockReset();
    TestBed.configureTestingModule({
      imports: [AboutPane],
      providers: [
        {
          provide: ElectronService,
          useValue: {
            getBitButlerVersion: () => '1.2.3',
            getBitButlerReleaseDate: () => null,
            openExternalUrl,
            goToRelease: vi.fn(),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(AboutPane);
    fixture.detectChanges();
  });

  it('shows the logo and version', () => {
    expect(root().querySelector('app-bb-logo')).not.toBeNull();
    expect(root().querySelector('.bb-about__version')!.textContent).toContain('v1.2.3');
  });

  it('links to the project page', () => {
    root().querySelector<HTMLButtonElement>('[data-testid="about-link-source"]')!.click();

    expect(openExternalUrl).toHaveBeenCalledWith('https://github.com/enisz/bitbutler');
  });
});
