import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgSelectComponent } from '@ng-select/ng-select';
import { PlatformService } from '../../services/platform.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TagSelect } from './tag-select';

describe('TagSelect', () => {
  let component: TagSelect;
  let fixture: ComponentFixture<TagSelect>;
  let mockQbService: any;

  beforeEach(async () => {
    mockQbService = {
      torrents: { tags: vi.fn().mockResolvedValue(['action', 'comedy']) },
    };

    await TestBed.configureTestingModule({
      imports: [TagSelect],
      providers: [
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
        { provide: QbService, useValue: mockQbService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TagSelect);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('says what to do in the empty field', () => {
    const select = fixture.debugElement.query(
      (el) => el.componentInstance instanceof NgSelectComponent,
    ).componentInstance as NgSelectComponent;
    expect(select.placeholder()).toBe('components.tag-select.placeholder');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('writeValue', () => {
    it('should set the select control value', () => {
      component.writeValue(['action', 'comedy']);
      expect(component.selectControl.value).toEqual(['action', 'comedy']);
    });
  });

  describe('setDisabledState', () => {
    it('should disable the control', () => {
      component.setDisabledState!(true);
      expect(component.selectControl.disabled).toBe(true);
    });

    it('should enable the control', () => {
      component.setDisabledState!(true);
      component.setDisabledState!(false);
      expect(component.selectControl.enabled).toBe(true);
    });
  });

  describe('addTag', () => {
    it('should return the trimmed term', () => {
      expect(component.addTag('  new-tag  ')).toBe('new-tag');
    });
  });

  describe('initialization', () => {
    it('should load all tags on init', async () => {
      await vi.waitUntil(() => component.tags().length > 0);
      expect(component.tags()).toEqual(['action', 'comedy']);
    });

    it('should call onChange when select control value changes', () => {
      const onChange = vi.fn();
      component.registerOnChange(onChange);
      component.selectControl.setValue(['action']);
      expect(onChange).toHaveBeenCalledWith(['action']);
    });
  });

  it.each([
    ['touch', true, 0],
    ['mouse', false, 1],
  ])('autofocus on %s', async (_label, touch, calls) => {
    Object.defineProperty(TestBed.inject(PlatformService), 'isTouch', { value: () => touch });
    const focus = vi.spyOn(NgSelectComponent.prototype, 'focus').mockImplementation(() => {});

    const other = TestBed.createComponent(TagSelect);
    other.componentRef.setInput('autofocus', true);
    other.detectChanges();
    await other.whenStable();

    expect(focus).toHaveBeenCalledTimes(calls);
    focus.mockRestore();
  });
});
