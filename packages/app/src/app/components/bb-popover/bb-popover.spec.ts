import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BbPopover } from './bb-popover';

describe('BbPopover', () => {
  let component: BbPopover;
  let fixture: ComponentFixture<BbPopover>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BbPopover],
    }).compileComponents();

    fixture = TestBed.createComponent(BbPopover);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should default subject to empty string', () => {
    expect(component.subject()).toBe('');
  });

  it('should default description to empty string', () => {
    expect(component.description()).toBe('');
  });

  it('should default placement to right', () => {
    expect(component.placement()).toBe('right');
  });

  it('should accept subject input', () => {
    fixture.componentRef.setInput('subject', 'Test subject');
    expect(component.subject()).toBe('Test subject');
  });

  it('should accept description input', () => {
    fixture.componentRef.setInput('description', 'Some description');
    expect(component.description()).toBe('Some description');
  });

  it('should accept custom placement', () => {
    fixture.componentRef.setInput('placement', 'top');
    expect(component.placement()).toBe('top');
  });

  it('passes a placement array ending with the opposite sides', () => {
    expect(component.placements()).toEqual(['right', 'top', 'bottom', 'left']);
    fixture.componentRef.setInput('placement', 'top');
    expect(component.placements()).toEqual(['top', 'bottom', 'right', 'left']);
  });

  describe('the button', () => {
    const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('button');
    const popover = () => document.querySelector('ngb-popover-window');

    afterEach(() => fixture.destroy());

    it('opens on click, not on hover, and is named by the subject', () => {
      fixture.componentRef.setInput('subject', 'Seeds');
      fixture.componentRef.setInput('description', 'Some description');
      fixture.detectChanges();
      expect(button().getAttribute('aria-label')).toBe('Seeds');

      button().dispatchEvent(new MouseEvent('mouseenter'));
      fixture.detectChanges();
      expect(popover()).toBeNull();

      button().click();
      fixture.detectChanges();
      expect(popover()?.textContent).toContain('Some description');
    });

    it('keeps Enter from a pressable row around it', () => {
      const onEnter = vi.fn();
      fixture.nativeElement.addEventListener('keydown', onEnter);
      button().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(onEnter).not.toHaveBeenCalled();
    });
  });
});
