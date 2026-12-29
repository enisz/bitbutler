import { TestBed } from '@angular/core/testing';
import { BbHighlight } from './bb-highlight';

describe('BbHighlight', () => {
  const create = (text: string, query: string) => {
    const fixture = TestBed.createComponent(BbHighlight);
    fixture.componentRef.setInput('text', text);
    fixture.componentRef.setInput('query', query);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('marks the match and adds no space to the text', () => {
    const element = create('my-ubuntu-iso', 'ubuntu');
    expect(element.textContent).toBe('my-ubuntu-iso');
    expect(element.querySelector('mark')?.textContent).toBe('ubuntu');
  });

  it('shows markup in a name as text', () => {
    const element = create('<img src=x> ubuntu', 'ubuntu');
    expect(element.querySelector('img')).toBeNull();
    expect(element.textContent).toBe('<img src=x> ubuntu');
  });
});
