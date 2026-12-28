import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgbTypeahead } from '@ng-bootstrap/ng-bootstrap';
import { NgSelectComponent } from '@ng-select/ng-select';
import { PlatformService } from '../../services/platform.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { SavePathSelect } from './save-path-select';

describe('SavePathSelect', () => {
  let component: SavePathSelect;
  let fixture: ComponentFixture<SavePathSelect>;
  let torrentsSignal: ReturnType<typeof signal<any[]>>;

  beforeEach(async () => {
    torrentsSignal = signal([]);

    await TestBed.configureTestingModule({
      imports: [SavePathSelect],
      providers: [{ provide: TorrentStoreService, useValue: { torrentsArray: torrentsSignal } }],
    }).compileComponents();

    fixture = TestBed.createComponent(SavePathSelect);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('paths', () => {
    it('should derive unique sorted paths from torrents', () => {
      torrentsSignal.set([
        { save_path: '/media/movies' },
        { save_path: '/downloads' },
        { save_path: '/media/movies' },
      ]);
      expect(component.paths()).toEqual(['/downloads', '/media/movies']);
    });

    it('should return empty array when no torrents', () => {
      expect(component.paths()).toEqual([]);
    });
  });

  describe('addTag', () => {
    it('should return the typed term as-is', () => {
      expect(component.addTag('/new/custom/path')).toBe('/new/custom/path');
    });

    it('should trim leading and trailing whitespace', () => {
      expect(component.addTag('  /new/custom/path  ')).toBe('/new/custom/path');
    });
  });

  describe('writeValue', () => {
    it('should set the select control value', () => {
      component.writeValue('/downloads');
      expect(component.selectControl.value).toBe('/downloads');
    });

    it('should set null', () => {
      component.writeValue(null);
      expect(component.selectControl.value).toBeNull();
    });
  });

  describe('setDisabledState', () => {
    it('should disable the control', () => {
      component.setDisabledState(true);
      expect(component.selectControl.disabled).toBe(true);
    });

    it('should enable the control', () => {
      component.setDisabledState(true);
      component.setDisabledState(false);
      expect(component.selectControl.enabled).toBe(true);
    });
  });

  describe('initialization', () => {
    it('should call onChange when selectControl value changes', () => {
      const onChange = vi.fn();
      component.registerOnChange(onChange);
      component.selectControl.setValue('/new/path');
      expect(onChange).toHaveBeenCalledWith('/new/path');
    });
  });

  describe('inputs', () => {
    it('should have clearable false by default', () => {
      expect(component.clearable()).toBe(false);
    });

    it('should have label null by default', () => {
      expect(component.label()).toBeNull();
    });
  });

  describe('position', () => {
    it('should be null by default', () => {
      expect(component.position()).toBeNull();
    });

    it('should resolve dropdownPosition to auto by default', () => {
      expect(component.resolvedDropdownPosition()).toBe('auto');
    });

    it('should resolve placement to the default flip array by default', () => {
      expect(component.resolvedPlacement()).toEqual([
        'bottom-start',
        'bottom-end',
        'top-start',
        'top-end',
      ]);
    });

    it('should pass a set position straight through to resolvedDropdownPosition', () => {
      fixture.componentRef.setInput('position', 'top');
      expect(component.resolvedDropdownPosition()).toBe('top');
    });

    it('should pass a set position straight through to resolvedPlacement', () => {
      fixture.componentRef.setInput('position', 'bottom');
      expect(component.resolvedPlacement()).toBe('bottom');
    });
  });

  describe('position wiring', () => {
    it('should pass resolvedDropdownPosition to the ng-select in select mode', () => {
      fixture.componentRef.setInput('inputType', 'select');
      fixture.componentRef.setInput('position', 'top');
      fixture.detectChanges();

      const ngSelect = fixture.debugElement.query(By.directive(NgSelectComponent))
        .componentInstance as NgSelectComponent;
      expect(ngSelect.dropdownPosition()).toBe('top');
    });

    it('should pass resolvedPlacement to the typeahead input in typeahead mode', () => {
      fixture.componentRef.setInput('inputType', 'typeahead');
      fixture.componentRef.setInput('position', 'bottom');
      fixture.detectChanges();

      const typeahead = fixture.debugElement
        .query(By.directive(NgbTypeahead))
        .injector.get(NgbTypeahead);
      expect(typeahead.placement).toBe('bottom');
    });

    it('should leave the ng-select at auto when position is unset', () => {
      fixture.componentRef.setInput('inputType', 'select');
      fixture.detectChanges();
      const ngSelect = fixture.debugElement.query(By.directive(NgSelectComponent))
        .componentInstance as NgSelectComponent;
      expect(ngSelect.dropdownPosition()).toBe('auto');
    });

    it('should leave the typeahead at its default placement when position is unset', () => {
      fixture.componentRef.setInput('inputType', 'typeahead');
      fixture.detectChanges();
      const typeahead = fixture.debugElement
        .query(By.directive(NgbTypeahead))
        .injector.get(NgbTypeahead);
      expect(typeahead.placement).toEqual(['bottom-start', 'bottom-end', 'top-start', 'top-end']);
    });
  });

  it.each([
    ['touch', true, 0],
    ['mouse', false, 1],
  ])('autofocus on %s', async (_label, touch, calls) => {
    Object.defineProperty(TestBed.inject(PlatformService), 'isTouch', { value: () => touch });
    const focus = vi.spyOn(NgSelectComponent.prototype, 'focus').mockImplementation(() => {});

    const other = TestBed.createComponent(SavePathSelect);
    other.componentRef.setInput('autofocus', true);
    other.detectChanges();
    await other.whenStable();

    expect(focus).toHaveBeenCalledTimes(calls);
    focus.mockRestore();
  });

  it('waits for the blur before marking a path being typed as touched', () => {
    const touched = vi.fn();
    component.registerOnTouched(touched);
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    Object.defineProperty(component, 'typeaheadInput', { value: () => ({ nativeElement: input }) });

    component.selectControl.setValue('/down');
    expect(touched).not.toHaveBeenCalled();

    component.onTypeaheadBlur();
    expect(touched).toHaveBeenCalledOnce();
    input.remove();
  });

  it('commits on Enter in typeahead mode and keeps the focus, so the form can submit', () => {
    fixture.componentRef.setInput('inputType', 'typeahead');
    fixture.detectChanges();
    const touched = vi.fn();
    component.registerOnTouched(touched);
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    document.body.appendChild(fixture.nativeElement);
    input.focus();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(touched).toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
    fixture.nativeElement.remove();
  });

  // ng-select takes '' as a chosen value and shows its clear button over an empty field.
  it.each([
    ['empty', '', false],
    ['no', null, false],
    ['a', '/downloads', true],
  ])('shows the clear button only with a value (%s path)', (_label, value, shown) => {
    fixture.componentRef.setInput('clearable', true);
    component.writeValue(value);
    fixture.detectChanges();
    expect(!!fixture.nativeElement.querySelector('.ng-clear-wrapper')).toBe(shown);
  });
});
