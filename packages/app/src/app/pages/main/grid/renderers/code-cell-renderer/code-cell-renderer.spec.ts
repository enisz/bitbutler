import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CodeCellRenderer } from './code-cell-renderer';

describe('CodeCellRenderer', () => {
  let component: CodeCellRenderer;
  let fixture: ComponentFixture<CodeCellRenderer>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CodeCellRenderer],
    }).compileComponents();

    fixture = TestBed.createComponent(CodeCellRenderer);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have empty value by default', () => {
    expect(component.value).toBe('');
  });

  it('agInit should set value from params', () => {
    component.agInit({ value: 'abc123hash', setTooltip: vi.fn() } as any);
    expect(component.value).toBe('abc123hash');
  });

  it('has a tooltip only while the value is cut off', () => {
    const setTooltip = vi.fn();
    const eGridCell = { scrollWidth: 100, clientWidth: 100 };
    component.agInit({ value: 'abc', setTooltip, eGridCell } as any);
    const [value, isCutOff] = setTooltip.mock.lastCall!;
    expect(value).toBe('abc');
    expect(isCutOff()).toBe(false);
    eGridCell.scrollWidth = 101;
    expect(isCutOff()).toBe(true);
  });

  it('refresh should update value and return true', () => {
    const result = component.refresh({ value: 'xyz789', setTooltip: vi.fn() } as any);
    expect(component.value).toBe('xyz789');
    expect(result).toBe(true);
  });
});
