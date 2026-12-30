import { highlightSelector } from './highlight-cell-renderer';

describe('highlightSelector', () => {
  const setTooltip = vi.fn();
  const select = (search: string, value: string | null) => {
    const params = {
      value,
      setTooltip,
      context: { getSearch: () => search, hasNote: () => false },
    } as never;
    const result = highlightSelector!(params);
    return result && (result.component as (p: unknown) => HTMLElement)(params);
  };

  it('leaves the cell to the grid without a search', () => {
    expect(select('', 'Ubuntu')).toBeUndefined();
  });

  it('marks the search in the value', () => {
    const element = select('ubuntu', 'Kubuntu <b>')!;
    expect(element.textContent).toBe('Kubuntu <b>');
    expect(element.querySelector('mark')?.textContent).toBe('ubuntu');
    expect(element.querySelector('b')).toBeNull();
  });

  it('has a tooltip only while the text is cut off', () => {
    const element = select('ubuntu', 'Kubuntu')!;
    const [value, isCutOff] = setTooltip.mock.lastCall!;
    expect(value).toBe('Kubuntu');
    expect(isCutOff()).toBe(false);

    Object.defineProperty(element, 'scrollWidth', { value: 10 });
    expect(isCutOff()).toBe(true);
  });

  it('shows an empty cell for a missing value', () => {
    expect(select('ubuntu', null)!.textContent).toBe('');
  });
});
