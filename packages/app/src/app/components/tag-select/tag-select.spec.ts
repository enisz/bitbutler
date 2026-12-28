import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgSelectComponent } from '@ng-select/ng-select';
import { PlatformService } from '../../services/platform.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { TagSelect } from './tag-select';

describe('TagSelect', () => {
  let component: TagSelect;
  let fixture: ComponentFixture<TagSelect>;
  let mockQbService: any;
  let tagsSet: ReturnType<typeof signal<Set<string>>>;

  beforeEach(async () => {
    tagsSet = signal(new Set(['comedy', 'action']));
    mockQbService = {
      torrents: { tags: vi.fn().mockResolvedValue(['action', 'comedy']) },
    };

    await TestBed.configureTestingModule({
      imports: [TagSelect],
      providers: [
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
        { provide: QbService, useValue: mockQbService },
        { provide: TorrentStoreService, useValue: { tagsSet } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TagSelect);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('leaves the empty field without a placeholder, as the category does', () => {
    const select = fixture.debugElement.query(
      (el) => el.componentInstance instanceof NgSelectComponent,
    ).componentInstance as NgSelectComponent;
    expect(select.placeholder() || '').toBe('');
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
    // The polling keeps the tags up to date; the select reads them instead of asking.
    it('lists the tags the polling already has, sorted, without a request', () => {
      expect(component.tags()).toEqual(['action', 'comedy']);
      expect(mockQbService.torrents.tags).not.toHaveBeenCalled();
    });

    it('follows the polling when a tag is added or removed elsewhere', () => {
      tagsSet.set(new Set(['drama']));
      expect(component.tags()).toEqual(['drama']);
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
