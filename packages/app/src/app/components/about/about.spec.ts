import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ElectronService } from '../../services/electron.service';
import { About } from './about';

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

  it('opens the release page from the version', () => {
    fixture.nativeElement.querySelector('.bb-about__version').click();
    expect(mockElectronService.goToRelease).toHaveBeenCalled();
  });

  it('opens a project link', () => {
    fixture.nativeElement.querySelector('app-about-links button').click();
    expect(mockElectronService.openExternalUrl).toHaveBeenCalledWith(
      'https://github.com/enisz/bitbutler',
    );
  });
});
