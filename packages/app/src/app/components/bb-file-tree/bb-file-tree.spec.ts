import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TorrentFileEntry } from '@bitbutler/shared';
import { TranslateModule } from '@ngx-translate/core';
import { ContextMenuService } from '../../services/context-menu.service';
import { ModalLauncherService } from '../../services/modal-launcher.service';
import { PlatformService } from '../../services/platform.service';
import { FakeResizeObserver } from '../../test-utils/fake-resize-observer';
import { BbFileTree, BbFileTreeNode, FileTreeChange } from './bb-file-tree';

const makeFile = (path: string, priority = 1, length = 1000, progress = 0): TorrentFileEntry => ({
  path,
  priority,
  length,
  progress,
});

const click = (mods: Partial<MouseEvent> = {}) =>
  ({ ctrlKey: false, metaKey: false, shiftKey: false, ...mods }) as MouseEvent;

describe('BbFileTree', () => {
  let component: BbFileTree;
  let fixture: ComponentFixture<BbFileTree>;
  let isTouch: ReturnType<typeof signal<boolean>>;
  let contextMenu: { openAt: ReturnType<typeof vi.fn> };
  let renameResult: Promise<unknown>;
  let modalLauncher: { open: ReturnType<typeof vi.fn> };
  let changes: FileTreeChange[];

  const node = (path: string): BbFileTreeNode => {
    let found: BbFileTreeNode | undefined;
    const walk = (nodes: BbFileTreeNode[]) =>
      nodes.forEach((n) => {
        if (n.fullPath === path) found = n;
        if (n.children) walk(n.children);
      });
    walk(component.data);
    if (!found) throw new Error(`no node ${path}`);
    return found;
  };
  const selected = () => [...component.selectedPaths()].sort();
  const setFiles = (files: TorrentFileEntry[]) => {
    fixture.componentRef.setInput('files', files);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    isTouch = signal(false);
    contextMenu = { openAt: vi.fn() };
    renameResult = Promise.reject(new Error('dismissed'));
    renameResult.catch(() => {});
    modalLauncher = {
      open: vi.fn(() => ({ componentInstance: {}, result: renameResult, setInput: vi.fn() })),
    };

    await TestBed.configureTestingModule({
      imports: [BbFileTree, TranslateModule.forRoot()],
      providers: [
        { provide: PlatformService, useValue: { isTouch, isPhone: () => false } },
        { provide: ContextMenuService, useValue: contextMenu },
        { provide: ModalLauncherService, useValue: modalLauncher },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BbFileTree);
    component = fixture.componentInstance;
    changes = [];
    component.changed.subscribe((e) => changes.push(e));
    fixture.componentRef.setInput('files', []);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('hasChild', () => {
    it('should return true for directory nodes', () => {
      const node: BbFileTreeNode = {
        name: 'dir',
        fullPath: 'dir',
        kind: 'dir',
        children: [{ name: 'file.txt', fullPath: 'dir/file.txt', kind: 'file' }],
      };
      expect(component.hasChild(0, node)).toBe(true);
    });

    it('should return false for nodes without children', () => {
      const node: BbFileTreeNode = { name: 'file.txt', fullPath: 'file.txt', kind: 'file' };
      expect(component.hasChild(0, node)).toBe(false);
    });
  });

  describe('getNodeDepth', () => {
    it('should return 0 for root-level nodes', () => {
      const node: BbFileTreeNode = { name: 'file.txt', fullPath: 'file.txt', kind: 'file' };
      expect(component.getNodeDepth(node)).toBe(0);
    });

    it('should return 1 for one level deep', () => {
      const node: BbFileTreeNode = { name: 'file.txt', fullPath: 'dir/file.txt', kind: 'file' };
      expect(component.getNodeDepth(node)).toBe(1);
    });

    it('should return 2 for two levels deep', () => {
      const node: BbFileTreeNode = { name: 'f', fullPath: 'a/b/f', kind: 'file' };
      expect(component.getNodeDepth(node)).toBe(2);
    });
  });

  describe('tree stats after files change', () => {
    it('should compute totalFiles from provided files', () => {
      fixture.componentRef.setInput('files', [makeFile('a.txt'), makeFile('b.txt')]);
      fixture.detectChanges();
      expect(component.totalFiles()).toBe(2);
    });

    it('should compute totalSize from file lengths', () => {
      fixture.componentRef.setInput('files', [
        makeFile('a.txt', 1, 500),
        makeFile('b.txt', 1, 300),
      ]);
      fixture.detectChanges();
      expect(component.totalSize()).toBe(800);
    });

    it('should count only selected files in selectedSize', () => {
      fixture.componentRef.setInput('files', [
        makeFile('a.txt', 1, 500),
        makeFile('b.txt', 0, 300),
      ]);
      fixture.detectChanges();
      expect(component.selectedSize()).toBe(500);
    });

    it('should count only downloading files', () => {
      fixture.componentRef.setInput('files', [
        makeFile('a.txt', 1),
        makeFile('b.txt', 0),
        makeFile('c.txt', 1),
      ]);
      fixture.detectChanges();
      expect(component.downloadCount()).toBe(2);
    });
  });

  describe('folder state', () => {
    beforeEach(() => setFiles([makeFile('dir/a.txt', 6, 100, 1), makeFile('dir/b.txt', 6, 300)]));

    it('sums the size and the downloaded part of its files', () => {
      expect(component.sizeOf(node('dir'))).toBe(400);
      expect(component.doneOf(node('dir'))).toBe(100);
      expect(component.progressOf(node('dir'))).toBe(0.25);
    });

    it('shows the priority its files share', () => {
      expect(component.priorityOf(node('dir'))).toBe(6);
    });

    it('shows normal for mixed priorities and skipped when nothing is downloaded', () => {
      setFiles([makeFile('dir/a.txt', 6), makeFile('dir/b.txt', 7)]);
      expect(component.priorityOf(node('dir'))).toBe(1);
      setFiles([makeFile('dir/a.txt', 0), makeFile('dir/b.txt', 0)]);
      expect(component.priorityOf(node('dir'))).toBe(0);
      expect(component.isIncluded(node('dir'))).toBe(false);
    });

    it('is partly included when only some of its files are downloaded', () => {
      setFiles([makeFile('dir/a.txt', 0), makeFile('dir/b.txt', 1)]);
      expect(component.isIncluded(node('dir'))).toBe(true);
      expect(component.isPartlyIncluded(node('dir'))).toBe(true);
    });
  });

  describe('does not change the files it was given', () => {
    it('keeps the input objects as they were', () => {
      const files = [makeFile('a.txt', 1)];
      setFiles(files);
      component.selectAll();
      component.setPriority(7);
      expect(files[0].priority).toBe(1);
    });
  });

  describe('selection with a mouse', () => {
    beforeEach(() => {
      setFiles([
        makeFile('dir/a.txt'),
        makeFile('dir/b.txt'),
        makeFile('c.txt'),
        makeFile('d.txt'),
      ]);
      component.expandAllNodes();
    });

    it('a click selects only that row', () => {
      component.onRowClick(node('c.txt'), click());
      component.onRowClick(node('d.txt'), click());
      expect(selected()).toEqual(['d.txt']);
    });

    it('a click on a folder selects it and toggles it', () => {
      component.onRowClick(node('dir'), click());
      expect(selected()).toEqual(['dir']);
      expect(component.isExpanded(node('dir'))).toBe(false);
    });

    it('Ctrl click adds and removes a row without toggling a folder', () => {
      component.onRowClick(node('c.txt'), click());
      component.onRowClick(node('dir'), click({ ctrlKey: true }));
      expect(selected()).toEqual(['c.txt', 'dir']);
      expect(component.isExpanded(node('dir'))).toBe(true);
      component.onRowClick(node('c.txt'), click({ ctrlKey: true }));
      expect(selected()).toEqual(['dir']);
    });

    it('Shift click selects the visible rows from the last clicked one', () => {
      component.onRowClick(node('dir/b.txt'), click());
      component.onRowClick(node('d.txt'), click({ shiftKey: true }));
      expect(selected()).toEqual(['c.txt', 'd.txt', 'dir/b.txt']);
    });

    it('a right click on an unselected row selects it and opens the menu', () => {
      component.onRowClick(node('c.txt'), click());
      const event = { clientX: 5, clientY: 6, preventDefault: vi.fn() } as unknown as MouseEvent;
      component.onContextMenu(node('d.txt'), event);
      expect(selected()).toEqual(['d.txt']);
      expect(contextMenu.openAt).toHaveBeenCalledWith(5, 6, expect.anything());
    });

    it('a right click on a selected row keeps the selection', () => {
      component.onRowClick(node('c.txt'), click());
      component.onRowClick(node('d.txt'), click({ ctrlKey: true }));
      const event = { clientX: 0, clientY: 0, preventDefault: vi.fn() } as unknown as MouseEvent;
      component.onContextMenu(node('d.txt'), event);
      expect(selected()).toEqual(['c.txt', 'd.txt']);
    });
  });

  describe('selection on touch', () => {
    beforeEach(() => {
      isTouch.set(true);
      setFiles([makeFile('dir/a.txt'), makeFile('c.txt'), makeFile('d.txt')]);
    });

    it('a tap on a file does nothing', () => {
      component.onRowClick(node('c.txt'), click());
      expect(selected()).toEqual([]);
    });

    it('a tap on a folder expands it without selecting it', () => {
      component.onRowClick(node('dir'), click());
      expect(selected()).toEqual([]);
      expect(component.isExpanded(node('dir'))).toBe(true);
    });

    it('a long press selects, then taps add and remove rows', () => {
      component.onLongPress(node('c.txt'));
      expect(component.selectionMode()).toBe(true);
      component.onRowClick(node('d.txt'), click());
      component.onRowClick(node('dir'), click());
      expect(selected()).toEqual(['c.txt', 'd.txt', 'dir']);
      expect(component.isExpanded(node('dir'))).toBe(false);
      component.onRowClick(node('c.txt'), click());
      expect(selected()).toEqual(['d.txt', 'dir']);
    });

    it('does not open the context menu, as the long press already selects', () => {
      const event = { clientX: 0, clientY: 0, preventDefault: vi.fn() } as unknown as MouseEvent;
      component.onContextMenu(node('c.txt'), event);
      expect(contextMenu.openAt).not.toHaveBeenCalled();
      expect(event.preventDefault).toHaveBeenCalled();
    });
  });

  describe('selection actions', () => {
    beforeEach(() => setFiles([makeFile('dir/a.txt'), makeFile('c.txt'), makeFile('d.txt')]));

    it('select all and invert act on the visible rows', () => {
      component.selectAll();
      expect(selected()).toEqual(['c.txt', 'd.txt', 'dir']);
      component.onRowClick(node('c.txt'), click());
      component.invertSelection();
      expect(selected()).toEqual(['d.txt', 'dir']);
    });

    it('drops selected rows the filter hides', () => {
      component.selectAll();
      component.onFilterInput('c.t');
      fixture.detectChanges();
      expect(selected()).toEqual(['c.txt']);
    });

    it('clear empties the selection', () => {
      component.selectAll();
      component.clearSelection();
      expect(selected()).toEqual([]);
    });

    it('rename is enabled for exactly one selected row', () => {
      const rename = () => component.actions().find((a) => a.id === 'rename')!;
      expect(rename().disabled).toBe(true);
      component.onRowClick(node('c.txt'), click());
      expect(rename().disabled).toBe(false);
      component.onRowClick(node('d.txt'), click({ ctrlKey: true }));
      expect(rename().disabled).toBe(true);
      expect(rename().titleKey).toBe('components.bb-file-tree.action.rename-one-only');
    });

    it('priority is disabled with nothing selected', () => {
      expect(component.actions().find((a) => a.id === 'priority')!.disabled).toBe(true);
    });
  });

  describe('changes', () => {
    beforeEach(() => setFiles([makeFile('dir/a.txt'), makeFile('dir/b.txt'), makeFile('c.txt')]));

    it('a priority on a folder applies to all its files and is reported at once', () => {
      component.onRowClick(node('dir'), click());
      component.setPriority(7);
      expect(changes).toHaveLength(1);
      expect(changes[0].files.map((f) => [f.path, f.priority])).toEqual([
        ['dir/a.txt', 7],
        ['dir/b.txt', 7],
        ['c.txt', 1],
      ]);
      expect(changes[0].renames).toEqual([]);
    });

    it('"do not download" is priority 0 and unticks the checkbox', () => {
      component.onRowClick(node('c.txt'), click());
      component.setPriority(0);
      expect(component.isIncluded(node('c.txt'))).toBe(false);
      expect(component.downloadCount()).toBe(2);
    });

    it('the checkbox skips a folder and brings back its priority', () => {
      component.onRowClick(node('dir'), click());
      component.setPriority(6);
      component.onCheckboxChange(node('dir'), false);
      expect(component.priorityOf(node('dir'))).toBe(0);
      component.onCheckboxChange(node('dir'), true);
      expect(component.priorityOf(node('dir'))).toBe(6);
      expect(changes).toHaveLength(3);
    });

    it('the checkbox on a file downloads it at normal priority', () => {
      component.onCheckboxChange(node('c.txt'), false);
      component.onCheckboxChange(node('c.txt'), true);
      expect(changes[1].files.find((f) => f.path === 'c.txt')!.priority).toBe(1);
    });

    it('reports the new stats after a change', () => {
      const stats: unknown[] = [];
      component.statsChange.subscribe((s) => stats.push(s));
      component.onCheckboxChange(node('c.txt'), false);
      expect(stats).toEqual([{ totalSize: 3000, selectedSize: 2000 }]);
    });
  });

  describe('rename', () => {
    beforeEach(() => setFiles([makeFile('dir/a.txt'), makeFile('dir/b.txt'), makeFile('c.txt')]));

    const renameTo = async (path: string, name: string) => {
      renameResult = Promise.resolve(name);
      // Ctrl so a folder is selected without toggling it.
      component.clearSelection();
      component.onRowClick(node(path), click({ ctrlKey: true }));
      await component.renameSelected();
    };

    it('asks with the name and the names next to it', async () => {
      await renameTo('dir/a.txt', 'z.txt');
      const ref = modalLauncher.open.mock.results[0].value;
      expect(ref.componentInstance).toBeDefined();
      expect(changes[0].renames).toEqual([{ oldPath: 'dir/a.txt', newPath: 'dir/z.txt' }]);
      expect(changes[0].files.map((f) => f.path)).toContain('dir/z.txt');
      expect(selected()).toEqual(['dir/z.txt']);
    });

    it('renaming a folder renames every file in it and keeps it expanded', async () => {
      component.expandAllNodes();
      await renameTo('dir', 'new');
      expect(changes[0].renames).toEqual([
        { oldPath: 'dir/a.txt', newPath: 'new/a.txt' },
        { oldPath: 'dir/b.txt', newPath: 'new/b.txt' },
      ]);
      expect(component.isExpanded(node('new'))).toBe(true);
      expect(component.visibleNodes().map((n) => n.fullPath)).toContain('new/a.txt');
    });

    it('reports renames from the paths the files came in with', async () => {
      await renameTo('c.txt', 'x.txt');
      await renameTo('x.txt', 'y.txt');
      expect(changes[1].renames).toEqual([{ oldPath: 'c.txt', newPath: 'y.txt' }]);
    });

    it('does nothing when the dialog is dismissed', async () => {
      component.onRowClick(node('c.txt'), click());
      await component.renameSelected();
      expect(changes).toEqual([]);
    });

    it('does not open the dialog with more than one row selected', async () => {
      component.selectAll();
      await component.renameSelected();
      expect(modalLauncher.open).not.toHaveBeenCalled();
    });
  });

  describe('file filtering', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('files', [
        makeFile('dir/alpha.txt'),
        makeFile('dir/beta.txt'),
        makeFile('other/gamma.txt'),
      ]);
      fixture.detectChanges();
    });

    it('should include all nodes in visibleNodes when filter is empty and expanded', () => {
      component.expandAllNodes();
      fixture.detectChanges();

      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const fileNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;

      const visible = component.visibleNodes();
      expect(visible).toContain(dirNode);
      expect(visible).toContain(fileNode);
    });

    it('should show matching files and their parent folders, hiding the rest', () => {
      component.expandAllNodes();
      component.onFilterInput('alpha');
      fixture.detectChanges();

      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;
      const betaNode = dirNode.children!.find((n) => n.name === 'beta.txt')!;
      const otherNode = component.data.find((n) => n.name === 'other')!;

      const visible = component.visibleNodes();
      expect(visible).toContain(dirNode);
      expect(visible).toContain(alphaNode);
      expect(visible).not.toContain(betaNode);
      expect(visible).not.toContain(otherNode);
    });

    it('should keep a matching folder visible without revealing non-matching children', () => {
      component.expandAllNodes();
      component.onFilterInput('dir');
      fixture.detectChanges();

      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;
      const betaNode = dirNode.children!.find((n) => n.name === 'beta.txt')!;

      const visible = component.visibleNodes();
      expect(visible).toContain(dirNode);
      expect(visible).not.toContain(alphaNode);
      expect(visible).not.toContain(betaNode);
    });

    it('should match case-insensitively', () => {
      component.expandAllNodes();
      component.onFilterInput('ALPHA');
      fixture.detectChanges();

      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;

      expect(component.visibleNodes()).toContain(alphaNode);
    });

    it('should report no matches when nothing matches the filter', () => {
      component.onFilterInput('zzz');
      fixture.detectChanges();

      expect(component.hasNoMatches()).toBe(true);
    });

    it('should not report no matches when the filter is empty', () => {
      expect(component.hasNoMatches()).toBe(false);
    });

    it('should not report no matches when there are matches', () => {
      component.onFilterInput('alpha');
      fixture.detectChanges();

      expect(component.hasNoMatches()).toBe(false);
    });

    it('should restore full visibility when the filter is cleared', () => {
      component.onFilterInput('alpha');
      fixture.detectChanges();

      component.clearFilter();
      fixture.detectChanges();

      const otherNode = component.data.find((n) => n.name === 'other')!;
      expect(component.filterText()).toBe('');
      expect(component.visibleNodes()).toContain(otherNode);
    });

    it('should not show a no-match message when there are matches', () => {
      component.onFilterInput('alpha');
      fixture.detectChanges();

      const message = fixture.nativeElement.querySelector('.bb-no-match');
      expect(message).toBeNull();
    });

    it('should show a no-match message when nothing matches the filter', () => {
      component.onFilterInput('zzz');
      fixture.detectChanges();

      const message = fixture.nativeElement.querySelector('.bb-no-match');
      expect(message).not.toBeNull();
    });

    it('should hide the no-match message once a match is found again', () => {
      component.onFilterInput('zzz');
      fixture.detectChanges();

      component.onFilterInput('alpha');
      fixture.detectChanges();

      const message = fixture.nativeElement.querySelector('.bb-no-match');
      expect(message).toBeNull();
    });
  });

  describe('expandAllNodes / collapseAllNodes', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('files', [makeFile('dir/a.txt'), makeFile('dir/b.txt')]);
      fixture.detectChanges();
    });

    it('should expand all folder nodes', () => {
      const dirNode = component.data.find((n) => n.name === 'dir')!;
      expect(component.isExpanded(dirNode)).toBe(false);

      component.expandAllNodes();

      expect(component.isExpanded(dirNode)).toBe(true);
    });

    it('should collapse all expanded folder nodes', () => {
      component.expandAllNodes();
      const dirNode = component.data.find((n) => n.name === 'dir')!;
      expect(component.isExpanded(dirNode)).toBe(true);

      component.collapseAllNodes();

      expect(component.isExpanded(dirNode)).toBe(false);
    });
  });

  describe('visibleNodes', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('files', [
        makeFile('dir/alpha.txt'),
        makeFile('dir/beta.txt'),
        makeFile('other/gamma.txt'),
      ]);
      fixture.detectChanges();
    });

    it('should only include root-level nodes by default', () => {
      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const otherNode = component.data.find((n) => n.name === 'other')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;

      const visible = component.visibleNodes();
      expect(visible).toContain(dirNode);
      expect(visible).toContain(otherNode);
      expect(visible).not.toContain(alphaNode);
    });

    it('should reveal a folder children after expanding it via toggle', () => {
      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;

      component.toggle(dirNode);

      expect(component.visibleNodes()).toContain(alphaNode);
    });

    it('should hide a folder children again after collapsing it via toggle', () => {
      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;

      component.toggle(dirNode);
      expect(component.visibleNodes()).toContain(alphaNode);

      component.toggle(dirNode);
      expect(component.visibleNodes()).not.toContain(alphaNode);
    });

    it('should reveal nested children for all folders after expandAllNodes', () => {
      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;
      const otherNode = component.data.find((n) => n.name === 'other')!;
      const gammaNode = otherNode.children!.find((n) => n.name === 'gamma.txt')!;

      component.expandAllNodes();

      const visible = component.visibleNodes();
      expect(visible).toContain(alphaNode);
      expect(visible).toContain(gammaNode);
    });

    it('should hide all nested children again after collapseAllNodes', () => {
      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;

      component.expandAllNodes();
      expect(component.visibleNodes()).toContain(alphaNode);

      component.collapseAllNodes();
      expect(component.visibleNodes()).not.toContain(alphaNode);
    });

    it('should exclude a non-matching expanded folder and its descendants entirely', () => {
      component.expandAllNodes();

      const otherNode = component.data.find((n) => n.name === 'other')!;
      const gammaNode = otherNode.children!.find((n) => n.name === 'gamma.txt')!;

      component.onFilterInput('alpha');
      fixture.detectChanges();

      const visible = component.visibleNodes();
      expect(visible).not.toContain(otherNode);
      expect(visible).not.toContain(gammaNode);
    });

    it('should keep a collapsed parent-of-match visible while hiding its children', () => {
      const dirNode = component.data.find((n) => n.name === 'dir')!;
      const alphaNode = dirNode.children!.find((n) => n.name === 'alpha.txt')!;

      component.onFilterInput('alpha');
      fixture.detectChanges();

      const visible = component.visibleNodes();
      expect(visible).toContain(dirNode);
      expect(visible).not.toContain(alphaNode);
    });
  });

  describe('layout by width', () => {
    let restore: () => void;
    let height: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      restore = FakeResizeObserver.install();
      // jsdom has no layout; the virtual scroller renders nothing into a 0px viewport.
      height = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
      fixture = TestBed.createComponent(BbFileTree);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('files', [
        makeFile('dir/a.txt'),
        makeFile(`dir/${'Very.Long.File.Name.'.repeat(8)}mkv`),
      ]);
      fixture.componentRef.setInput('expandAll', true);
      fixture.detectChanges();
    });

    afterEach(() => {
      height.mockRestore();
      restore();
    });

    const settle = async (width: number) => {
      FakeResizeObserver.resizeAll(width);
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 50));
      fixture.detectChanges();
    };
    const q = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;

    it('wide rows are one line of 36px with the meta at the end', async () => {
      await settle(900);
      expect(component.sizes()).toEqual([36, 36, 36]);
      expect(q('.bb-row--file .bb-row__head .bb-meta')).not.toBeNull();
      expect(q('.bb-row__meta')).toBeNull();
      expect(q('.bb-row--file .bb-spacer')).not.toBeNull();
    });

    it('narrow cards grow with the name and put progress and meta under it', async () => {
      await settle(400);
      const [, short, long] = component.sizes();
      expect(long).toBeGreaterThan(short);
      expect(q('.bb-row--file .bb-row__progress')).not.toBeNull();
      expect(q('.bb-row--file .bb-row__meta .bb-pill')).not.toBeNull();
      expect(q('.bb-row--file .bb-spacer')).toBeNull();
    });

    it('shows the selection bar only while something is selected', async () => {
      await settle(900);
      expect(q('[data-testid="tree-selection"]')).toBeNull();
      component.selectAll();
      fixture.detectChanges();
      expect(q('[data-testid="tree-selection"]').textContent).toContain(
        'components.bb-file-tree.selection.count',
      );
    });

    it('a click on a row selects it', async () => {
      await settle(900);
      (q('.bb-row--file') as HTMLElement).click();
      fixture.detectChanges();
      expect(q('.bb-row--file').classList).toContain('bb-row--selected');
    });

    it('the chevron toggles a folder without selecting it', async () => {
      await settle(900);
      q('[data-testid="tree-toggle"]').click();
      fixture.detectChanges();
      expect(component.selectionCount()).toBe(0);
      expect(component.visibleNodes()).toHaveLength(1);
    });
  });
});
