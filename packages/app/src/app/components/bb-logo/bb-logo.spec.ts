import { ComponentFixture, TestBed } from '@angular/core/testing';
import pkg from '../../../../package.json';
import { FAMILY_ACCENT_COLORS } from '../../services/theme.service';
import { BbLogo } from './bb-logo';
import { majorOf } from './version-number';

describe('BbLogo', () => {
  let component: BbLogo;
  let fixture: ComponentFixture<BbLogo>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BbLogo],
    }).compileComponents();

    fixture = TestBed.createComponent(BbLogo);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // The round clip is found by id: a shared id points every logo at the first one in the page, and
  // when that one is hidden the clip fails and the square, accent-coloured base shows.
  it('gives each logo its own clip id', () => {
    const other = TestBed.createComponent(BbLogo);
    other.detectChanges();

    const clipOf = (el: HTMLElement) => ({
      id: el.querySelector('clipPath')?.id,
      ref: el.querySelector('g[clip-path]')?.getAttribute('clip-path'),
    });
    const a = clipOf(fixture.nativeElement);
    const b = clipOf(other.nativeElement);

    expect(a.id).toBeTruthy();
    expect(a.id).not.toBe(b.id);
    expect(a.ref).toBe(`url(#${a.id})`);
    expect(b.ref).toBe(`url(#${b.id})`);
  });

  it('should render an svg sized by the default size input', () => {
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('width')).toBe('190');
    expect(svg?.getAttribute('height')).toBe('190');
  });

  it('should resize the svg when the size input changes', () => {
    fixture.componentRef.setInput('size', 48);
    fixture.detectChanges();

    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('48');
    expect(svg?.getAttribute('height')).toBe('48');
  });

  describe('the major version', () => {
    const number = () => fixture.nativeElement.querySelector('.bb-logo__version');
    const show = (size: number, major: number | null) => {
      fixture.componentRef.setInput('size', size);
      fixture.componentRef.setInput('major', major);
      fixture.detectChanges();
    };

    it('is the one of the app', () => {
      expect(component.major()).toBe(majorOf(pkg.version));
      expect(number()).not.toBeNull();
    });

    it('changes with the version', () => {
      show(190, 3);
      const three = number().getAttribute('d');
      show(190, 4);
      expect(number().getAttribute('d')).not.toBe(three);
    });

    it('is left out where it could not be read', () => {
      show(40, 3);
      expect(number()).not.toBeNull();
      show(20, 3);
      expect(number()).toBeNull();
    });

    it('is left out without a version', () => {
      show(190, null);
      expect(number()).toBeNull();
    });
  });

  it('should leave color unset by default so it inherits the active theme accent', () => {
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    expect(svg?.style.color).toBe('');
  });

  it('should pin color to the given family accent when family is set', () => {
    fixture.componentRef.setInput('family', 'aurora');
    fixture.detectChanges();

    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    expect(svg?.style.color).toBe('rgb(43, 179, 177)');
    expect(FAMILY_ACCENT_COLORS['aurora']).toBe('#2bb3b1');
  });
});
