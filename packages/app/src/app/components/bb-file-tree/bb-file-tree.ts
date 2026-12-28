import { ScrollingModule, VIRTUAL_SCROLL_STRATEGY } from '@angular/cdk/scrolling';
import { NestedTreeControl } from '@angular/cdk/tree';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { TorrentFileEntry } from '@bitbutler/shared';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faAnglesUp,
  faBan,
  faCheckDouble,
  faCircleChevronDown,
  faCircleChevronUp,
  faCircleHalfStroke,
  faExclamation,
  faFolder,
  faFolderOpen,
  faMagnifyingGlass,
  faMinus,
  faPenToSquare,
  faSliders,
  faX,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbTooltip } from '../../directives/bb-tooltip';
import { LongPressDirective } from '../../directives/long-press';
import { ContextMenuEntry } from '../../pages/main/grid/context-menu/context-menu.types';
import { FilesizePipe } from '../../pipes/filesize-pipe';
import { ContextMenuService } from '../../services/context-menu.service';
import { ModalLauncherService } from '../../services/modal-launcher.service';
import { PlatformService } from '../../services/platform.service';
import { setModalInput } from '../../utils/modal-input';
import { isNarrow, observeWidth } from '../../utils/observe-width';
import { BbActionBar } from '../bb-action-bar/bb-action-bar';
import { BbAction } from '../bb-action-bar/bb-action-bar.model';
import { BbProgress } from '../bb-progress/bb-progress';
import { BbCheckbox } from '../form-controls/bb-checkbox/bb-checkbox';
import { getFileIcon } from './file-icon';
import {
  MeasureText,
  ROW_HEIGHT,
  VariableSizeScrollStrategy,
  canvasMeasure,
  cardHeight,
  cardNameWidth,
  lineCount,
} from './file-tree-layout';

export type BbFileTreeNode = {
  name: string;
  fullPath: string;
  kind: 'dir' | 'file';
  children?: BbFileTreeNode[];
  file?: TorrentFileEntry;
};

/** Every file with its current priority and path, plus the renames since the files came in. */
export type FileTreeChange = {
  files: TorrentFileEntry[];
  renames: { oldPath: string; newPath: string }[];
};

export type FileTreeStats = { totalSize: number; selectedSize: number };

/** What a folder sums up to, for its row. */
export type FolderSummary = {
  size: number;
  done: number;
  files: number;
  included: number;
  /** The one priority all included files share, 1 when they differ or none is included. */
  priority: number;
};

export const FILE_PRIORITY = { skip: 0, normal: 1, high: 6, max: 7 } as const;

/** Below this width a row becomes a card. */
const NARROW_BELOW = 560;
/** Room the scrollbar may take from a card. */
const SCROLLBAR_PX = 12;

const PRIORITY_KEYS: Record<number, string> = {
  0: 'components.bb-file-tree.priority-option.skipped',
  1: 'components.bb-file-tree.priority-option.normal',
  6: 'components.bb-file-tree.priority-option.high',
  7: 'components.bb-file-tree.priority-option.max',
};

/**
 * The files of a torrent as a tree. Rows are selected like the torrent cards (click, Ctrl/Shift
 * with a mouse, long press then taps on touch) and the selection is acted on from an action bar
 * or the context menu. Every change is reported at once through `changed`; there is no edit mode.
 */
@Component({
  selector: 'app-bb-file-tree',
  imports: [
    ScrollingModule,
    NgTemplateOutlet,
    DecimalPipe,
    FilesizePipe,
    BbProgress,
    BbTooltip,
    BbCheckbox,
    BbActionBar,
    LongPressDirective,
    FontAwesomeModule,
    TranslatePipe,
  ],
  providers: [
    { provide: VIRTUAL_SCROLL_STRATEGY, useFactory: () => new VariableSizeScrollStrategy() },
  ],
  templateUrl: './bb-file-tree.html',
  styleUrl: './bb-file-tree.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.bb-tree--narrow]': 'narrow()',
    '(keydown.escape)': 'clearSelection()',
  },
})
export class BbFileTree {
  readonly files = input.required<TorrentFileEntry[]>();
  readonly expandAll = input(false);
  readonly showMeta = input(true);
  readonly hideProgress = input(false);

  readonly changed = output<FileTreeChange>();
  readonly statsChange = output<FileTreeStats>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly contextMenu = inject(ContextMenuService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly scrollStrategy = inject(VIRTUAL_SCROLL_STRATEGY) as VariableSizeScrollStrategy;
  public readonly isTouch = inject(PlatformService).isTouch;

  private readonly width = observeWidth(this.host);
  public readonly narrow = isNarrow(this.width, NARROW_BELOW);

  public treeControl = new NestedTreeControl<BbFileTreeNode>((n) => n.children ?? []);
  public data: BbFileTreeNode[] = [];
  private readonly dataVersion = signal(0);
  private readonly expansionVersion = signal(0);
  private folderPriorityMemory = new Map<string, number>();

  public readonly filterText = signal('');

  public readonly selectedPaths = signal<ReadonlySet<string>>(new Set());
  public readonly selectionCount = computed(() => this.selectedPaths().size);
  /** Touch only: something is selected, so taps change the selection. */
  public readonly selectionMode = computed(() => this.isTouch() && this.selectionCount() > 0);
  private anchorPath: string | null = null;

  public readonly totalFiles = signal(0);
  public readonly allFolders = signal(0);
  public readonly totalFolders = signal(0);
  public readonly totalSize = signal(0);
  public readonly selectedSize = signal(0);
  public readonly downloadCount = signal(0);

  public readonly icon = {
    faCircleChevronDown,
    faCircleChevronUp,
    faMagnifyingGlass,
    faFolder,
    faFolderOpen,
    faX,
    faXmark,
  };
  public readonly getFileIcon = getFileIcon;
  public readonly priorityKey = (priority: number | undefined) =>
    PRIORITY_KEYS[priority ?? 1] ?? PRIORITY_KEYS[1];

  public readonly visiblePaths = computed<Set<string> | null>(() => {
    this.dataVersion();
    const query = this.filterText().trim().toLowerCase();
    if (!query) return null;
    return computeVisiblePaths(this.data, query);
  });

  public readonly hasNoMatches = computed(() => {
    if (!this.filterText().trim()) return false;
    return (this.visiblePaths()?.size ?? 0) === 0;
  });

  public readonly visibleNodes = computed<BbFileTreeNode[]>(() => {
    this.dataVersion();
    this.expansionVersion();
    const visiblePaths = this.visiblePaths();
    const result: BbFileTreeNode[] = [];
    const walk = (nodes: BbFileTreeNode[]) => {
      for (const node of nodes) {
        if (visiblePaths !== null && !visiblePaths.has(node.fullPath)) continue;
        result.push(node);
        if (node.kind === 'dir' && node.children?.length && this.treeControl.isExpanded(node)) {
          walk(node.children);
        }
      }
    };
    walk(this.data);
    return result;
  });

  /** Sums for every folder, keyed by its path. */
  public readonly folders = computed<Map<string, FolderSummary>>(() => {
    this.dataVersion();
    const result = new Map<string, FolderSummary>();
    for (const node of this.data) if (node.kind === 'dir') summarize(node, result);
    return result;
  });

  private measure: MeasureText | null = null;

  /** Height of every visible node, in the order of `visibleNodes`. */
  public readonly sizes = computed<number[]>(() => {
    const nodes = this.visibleNodes();
    if (!this.narrow()) return nodes.map(() => ROW_HEIGHT);
    const width = this.width() - SCROLLBAR_PX;
    const withProgress = !this.hideProgress();
    const measure = (this.measure ??= canvasMeasure(this.nameFont()));
    return nodes.map((node) =>
      cardHeight(
        lineCount(
          node.name,
          cardNameWidth(width, this.getNodeDepth(node), node.kind === 'file'),
          measure,
        ),
        withProgress,
      ),
    );
  });

  public readonly actions = computed<BbAction[]>(() => {
    const count = this.selectionCount();
    return [
      {
        id: 'priority',
        labelKey: 'components.bb-file-tree.action.priority',
        icon: faSliders,
        disabled: count === 0,
        groups: [
          {
            id: 'priorities',
            actions: [
              this.priorityAction('skip', faBan, FILE_PRIORITY.skip),
              this.priorityAction('normal', faMinus, FILE_PRIORITY.normal),
              this.priorityAction('high', faAnglesUp, FILE_PRIORITY.high),
              this.priorityAction('max', faExclamation, FILE_PRIORITY.max),
            ],
          },
        ],
      },
      {
        id: 'rename',
        labelKey: 'components.bb-file-tree.action.rename',
        icon: faPenToSquare,
        disabled: count !== 1,
        titleKey: count > 1 ? 'components.bb-file-tree.action.rename-one-only' : undefined,
        run: () => void this.renameSelected(),
      },
      {
        id: 'select-all',
        labelKey: 'components.bb-file-tree.action.select-all',
        icon: faCheckDouble,
        run: () => this.selectAll(),
      },
      {
        id: 'invert',
        labelKey: 'components.bb-file-tree.action.invert',
        icon: faCircleHalfStroke,
        run: () => this.invertSelection(),
      },
    ];
  });

  trackByPath = (_index: number, node: BbFileTreeNode): string => node.fullPath;

  constructor() {
    effect(() => {
      const files = this.files();
      untracked(() => this.load(files));
    });

    effect(() => this.scrollStrategy.setSizes(this.sizes()));

    // A selected row the filter hides must not be acted on.
    effect(() => {
      const visible = this.visiblePaths();
      if (visible === null) return;
      const selected = untracked(() => this.selectedPaths());
      if ([...selected].some((path) => !visible.has(path))) {
        this.selectedPaths.set(new Set([...selected].filter((path) => visible.has(path))));
      }
    });
  }

  // ── Loading ────────────────────────────────────────────────────────────────

  private load(input: TorrentFileEntry[]): void {
    // Copies: the tree changes priorities and names, the host's objects stay as they came.
    const files = input.map((f) => ({ ...f }));

    if (this.data.length > 0) {
      const byPath = new Map(files.map((f) => [normalizePath(f.path), f]));
      if (updateNodeFiles(this.data, byPath) === files.length) {
        this.dataVersion.update((v) => v + 1);
        this.totalFiles.set(files.length);
        this.calculateStats();
        return;
      }
    }

    const expandedPaths = new Set(this.treeControl.expansionModel.selected.map((n) => n.fullPath));
    this.data = buildTree(files);
    this.dataVersion.update((v) => v + 1);
    this.totalFiles.set(files.length);
    this.calculateStats();
    this.pruneSelection();

    if (this.expandAll()) this.expandAllNodes();
    else this.restoreExpansionState(this.data, expandedPaths);
  }

  // ── Row values ─────────────────────────────────────────────────────────────

  /** A file that is downloaded, or a folder with at least one such file. */
  public isIncluded(node: BbFileTreeNode): boolean {
    if (node.kind === 'file') return node.file?.priority !== 0;
    return (this.folders().get(node.fullPath)?.included ?? 0) > 0;
  }

  public isPartlyIncluded(node: BbFileTreeNode): boolean {
    const summary = node.kind === 'dir' ? this.folders().get(node.fullPath) : undefined;
    return !!summary && summary.included > 0 && summary.included < summary.files;
  }

  /** A folder shows the priority its included files share, or skipped when none is included. */
  public priorityOf(node: BbFileTreeNode): number {
    if (node.kind === 'file') return node.file?.priority ?? FILE_PRIORITY.normal;
    const summary = this.folders().get(node.fullPath);
    return summary?.included ? summary.priority : FILE_PRIORITY.skip;
  }

  public sizeOf(node: BbFileTreeNode): number {
    if (node.kind === 'file') return Number(node.file?.length) || 0;
    return this.folders().get(node.fullPath)?.size ?? 0;
  }

  public doneOf(node: BbFileTreeNode): number {
    if (node.kind === 'file') return this.sizeOf(node) * (node.file?.progress ?? 0);
    return this.folders().get(node.fullPath)?.done ?? 0;
  }

  /** 0 to 1. */
  public progressOf(node: BbFileTreeNode): number {
    if (node.kind === 'file') return node.file?.progress ?? 0;
    const size = this.sizeOf(node);
    return size > 0 ? this.doneOf(node) / size : 0;
  }

  // ── Selection ──────────────────────────────────────────────────────────────

  public isSelected(node: BbFileTreeNode): boolean {
    return this.selectedPaths().has(node.fullPath);
  }

  public onRowClick(node: BbFileTreeNode, event: MouseEvent): void {
    if (this.isTouch()) {
      if (this.selectionMode()) this.toggleSelected(node);
      else if (node.kind === 'dir') this.toggle(node);
      return;
    }
    if (event.shiftKey && this.selectRange(node)) return;
    if (event.ctrlKey || event.metaKey) {
      this.toggleSelected(node);
    } else {
      this.selectedPaths.set(new Set([node.fullPath]));
      if (node.kind === 'dir') this.toggle(node);
    }
    this.anchorPath = node.fullPath;
  }

  public onLongPress(node: BbFileTreeNode): void {
    if (this.selectionMode()) this.toggleSelected(node);
    else this.selectedPaths.set(new Set([node.fullPath]));
    this.anchorPath = node.fullPath;
  }

  public onContextMenu(node: BbFileTreeNode, event: MouseEvent): void {
    event.preventDefault();
    // Touch devices raise this on a long press, which already selects.
    if (this.isTouch()) return;
    if (!this.isSelected(node)) {
      this.selectedPaths.set(new Set([node.fullPath]));
      this.anchorPath = node.fullPath;
    }
    this.contextMenu.openAt(event.clientX, event.clientY, { items: this.menuEntries() });
  }

  public selectAll(): void {
    this.selectedPaths.set(new Set(this.visibleNodes().map((n) => n.fullPath)));
  }

  public invertSelection(): void {
    const selected = this.selectedPaths();
    this.selectedPaths.set(
      new Set(
        this.visibleNodes()
          .map((n) => n.fullPath)
          .filter((path) => !selected.has(path)),
      ),
    );
  }

  public clearSelection(): void {
    if (this.selectionCount() > 0) this.selectedPaths.set(new Set());
  }

  private toggleSelected(node: BbFileTreeNode): void {
    const next = new Set(this.selectedPaths());
    if (!next.delete(node.fullPath)) next.add(node.fullPath);
    this.selectedPaths.set(next);
  }

  private selectRange(node: BbFileTreeNode): boolean {
    const nodes = this.visibleNodes();
    const from = nodes.findIndex((n) => n.fullPath === this.anchorPath);
    const to = nodes.indexOf(node);
    if (from < 0 || to < 0) return false;
    const range = nodes.slice(Math.min(from, to), Math.max(from, to) + 1);
    this.selectedPaths.set(new Set(range.map((n) => n.fullPath)));
    return true;
  }

  private selectedNodes(): BbFileTreeNode[] {
    const selected = this.selectedPaths();
    const result: BbFileTreeNode[] = [];
    walkNodes(this.data, (node) => {
      if (selected.has(node.fullPath)) result.push(node);
    });
    return result;
  }

  private pruneSelection(): void {
    const existing = new Set<string>();
    walkNodes(this.data, (node) => existing.add(node.fullPath));
    const selected = this.selectedPaths();
    if ([...selected].some((path) => !existing.has(path))) {
      this.selectedPaths.set(new Set([...selected].filter((path) => existing.has(path))));
    }
  }

  // ── Changes ────────────────────────────────────────────────────────────────

  /** Sets the priority of every selected file and of every file in a selected folder. */
  public setPriority(priority: number): void {
    const nodes = this.selectedNodes();
    if (nodes.length === 0) return;
    for (const node of nodes) {
      forEachFile(node, (f) => (f.priority = priority));
      if (node.kind === 'dir') this.folderPriorityMemory.delete(node.fullPath);
    }
    this.commit();
  }

  /** The checkbox: downloads a file or folder or skips it, remembering a folder's priority. */
  public onCheckboxChange(node: BbFileTreeNode, checked: boolean): void {
    if (node.kind === 'file') {
      if (node.file) node.file.priority = checked ? FILE_PRIORITY.normal : FILE_PRIORITY.skip;
    } else if (checked) {
      const restored = this.folderPriorityMemory.get(node.fullPath) ?? FILE_PRIORITY.normal;
      forEachFile(node, (f) => (f.priority = restored));
    } else {
      this.folderPriorityMemory.set(node.fullPath, this.folders().get(node.fullPath)!.priority);
      forEachFile(node, (f) => (f.priority = FILE_PRIORITY.skip));
    }
    this.commit();
  }

  /** Asks for a new name for the one selected file or folder. */
  public async renameSelected(): Promise<void> {
    const [node] = this.selectedNodes();
    if (!node || this.selectionCount() !== 1) return;

    const { RenameFile } = await import('../../modals/rename-file/rename-file');
    const ref = this.modalLauncher.open(RenameFile, { kind: 'confirm' });
    setModalInput(ref, 'name', node.name);
    setModalInput(ref, 'kind', node.kind);
    setModalInput(
      ref,
      'siblingNames',
      this.siblingsOf(node).map((n) => n.name),
    );

    let name: string;
    try {
      name = await ref.result;
    } catch {
      return; // dismissed
    }
    if (!name || name === node.name) return;

    node.name = name;
    this.renamePaths(node, parentPath(node.fullPath));
    this.selectedPaths.set(new Set([node.fullPath]));
    this.anchorPath = node.fullPath;
    this.commit();
  }

  private commit(): void {
    this.dataVersion.update((v) => v + 1);
    this.calculateStats();
    this.changed.emit({ files: flatten(this.data, ''), renames: collectRenames(this.data, '') });
  }

  /** Gives a renamed node and everything under it their new paths, keeping folders expanded. */
  private renamePaths(node: BbFileTreeNode, parent: string): void {
    const wasExpanded = node.kind === 'dir' && this.treeControl.isExpanded(node);
    if (wasExpanded) this.treeControl.collapse(node);
    node.fullPath = parent ? `${parent}/${node.name}` : node.name;
    for (const child of node.children ?? []) this.renamePaths(child, node.fullPath);
    if (wasExpanded) this.treeControl.expand(node);
  }

  private siblingsOf(node: BbFileTreeNode): BbFileTreeNode[] {
    const parent = parentPath(node.fullPath);
    let siblings = this.data;
    if (parent) {
      walkNodes(this.data, (n) => {
        if (n.fullPath === parent) siblings = n.children ?? [];
      });
    }
    return siblings.filter((n) => n !== node);
  }

  // ── Menus ──────────────────────────────────────────────────────────────────

  private priorityAction(id: string, icon: BbAction['icon'], priority: number): BbAction {
    return {
      id: `priority-${id}`,
      labelKey:
        priority === FILE_PRIORITY.skip
          ? 'components.bb-file-tree.priority-option.do-not-download'
          : PRIORITY_KEYS[priority],
      icon,
      run: () => this.setPriority(priority),
    };
  }

  /** The action bar's actions as context menu entries. */
  private menuEntries(): ContextMenuEntry[] {
    const toItem = (action: BbAction): ContextMenuEntry =>
      action.groups
        ? {
            kind: 'submenu',
            id: action.id,
            label: action.labelKey,
            icon: action.icon,
            disabled: action.disabled,
            children: action.groups.flatMap((group) => group.actions.map(toItem)),
          }
        : {
            kind: 'item',
            id: action.id,
            label: action.labelKey,
            icon: action.icon,
            disabled: action.disabled,
            tooltip: action.titleKey,
            action: () => action.run?.(),
          };
    const [priority, rename, ...selection] = this.actions();
    return [toItem(priority), toItem(rename), { kind: 'divider' }, ...selection.map(toItem)];
  }

  // ── Stats ──────────────────────────────────────────────────────────────────

  calculateStats(): void {
    const files: TorrentFileEntry[] = [];
    walkNodes(this.data, (node) => {
      if (node.file) files.push(node.file);
    });
    this.totalSize.set(files.reduce((acc, f) => acc + (Number(f.length) || 0), 0));
    this.selectedSize.set(
      files.reduce((acc, f) => acc + (f.priority !== 0 ? Number(f.length) || 0 : 0), 0),
    );
    this.downloadCount.set(files.filter((f) => f.priority !== 0).length);
    let folders = 0;
    let activeFolders = 0;
    for (const summary of untracked(() => this.folders()).values()) {
      folders++;
      if (summary.included > 0) activeFolders++;
    }
    this.allFolders.set(folders);
    this.totalFolders.set(activeFolders);
    this.statsChange.emit({ totalSize: this.totalSize(), selectedSize: this.selectedSize() });
  }

  // ── Expansion and filter ───────────────────────────────────────────────────

  onFilterInput(value: string): void {
    this.filterText.set(value);
  }

  clearFilter(): void {
    this.filterText.set('');
  }

  hasChild = (_: number, node: BbFileTreeNode) => !!node.children?.length;
  toggle = (node: BbFileTreeNode) => {
    this.treeControl.toggle(node);
    this.expansionVersion.update((v) => v + 1);
  };
  isExpanded = (node: BbFileTreeNode) => this.treeControl.isExpanded(node);
  getNodeDepth = (node: BbFileTreeNode): number =>
    node.fullPath ? node.fullPath.split('/').length - 1 : 0;

  expandAllNodes(): void {
    walkNodes(this.data, (node) => {
      if (node.children?.length) this.treeControl.expand(node);
    });
    this.expansionVersion.update((v) => v + 1);
  }

  collapseAllNodes(): void {
    this.treeControl.collapseAll();
    this.expansionVersion.update((v) => v + 1);
  }

  private restoreExpansionState(nodes: BbFileTreeNode[], expandedPaths: Set<string>): void {
    walkNodes(nodes, (node) => {
      if (node.children?.length && expandedPaths.has(node.fullPath)) this.treeControl.expand(node);
    });
    this.expansionVersion.update((v) => v + 1);
  }

  // ── Layout ─────────────────────────────────────────────────────────────────

  /** The font the card names are set in (see `.bb-name` in the scss), for measuring them. */
  private nameFont(): string {
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    const rem = root ? parseFloat(getComputedStyle(root).fontSize) || 16 : 16;
    const family = getComputedStyle(this.host.nativeElement).fontFamily || 'sans-serif';
    return `${0.9 * rem}px ${family}`;
  }
}

function normalizePath(path: string | undefined): string {
  return (path ?? '').replace(/\\/g, '/').replace(/\/+$/, '').replace(/^\/+/, '');
}

function parentPath(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash >= 0 ? path.slice(0, slash) : '';
}

function walkNodes(nodes: BbFileTreeNode[], visit: (node: BbFileTreeNode) => void): void {
  for (const node of nodes) {
    visit(node);
    if (node.children) walkNodes(node.children, visit);
  }
}

function forEachFile(node: BbFileTreeNode, action: (f: TorrentFileEntry) => void): void {
  if (node.file) action(node.file);
  node.children?.forEach((child) => forEachFile(child, action));
}

function summarize(node: BbFileTreeNode, result: Map<string, FolderSummary>): FolderSummary {
  const summary: FolderSummary = { size: 0, done: 0, files: 0, included: 0, priority: 1 };
  const priorities = new Set<number>();
  forEachFile(node, (f) => {
    const length = Number(f.length) || 0;
    summary.size += length;
    summary.done += length * (f.progress ?? 0);
    summary.files++;
    if (f.priority !== 0) {
      summary.included++;
      priorities.add(f.priority ?? 1);
    }
  });
  if (priorities.size === 1) summary.priority = [...priorities][0];
  result.set(node.fullPath, summary);
  node.children?.forEach((child) => {
    if (child.kind === 'dir') summarize(child, result);
  });
  return summary;
}

function updateNodeFiles(nodes: BbFileTreeNode[], byPath: Map<string, TorrentFileEntry>): number {
  let count = 0;
  for (const node of nodes) {
    if (node.kind === 'file') {
      const file = byPath.get(node.fullPath);
      if (!file) return -1;
      node.file = file;
      count++;
    } else {
      const inner = updateNodeFiles(node.children ?? [], byPath);
      if (inner === -1) return -1;
      count += inner;
    }
  }
  return count;
}

function flatten(nodes: BbFileTreeNode[], parent: string): TorrentFileEntry[] {
  const result: TorrentFileEntry[] = [];
  for (const node of nodes) {
    const path = parent ? `${parent}/${node.name}` : node.name;
    if (node.kind === 'file' && node.file) result.push({ ...node.file, path });
    if (node.children) result.push(...flatten(node.children, path));
  }
  return result;
}

/** From each file's path as it came in to its path now. */
function collectRenames(
  nodes: BbFileTreeNode[],
  parent: string,
): { oldPath: string; newPath: string }[] {
  const result: { oldPath: string; newPath: string }[] = [];
  for (const node of nodes) {
    const path = parent ? `${parent}/${node.name}` : node.name;
    if (node.kind === 'file' && node.file) {
      const original = normalizePath(node.file.path);
      if (original !== path) result.push({ oldPath: original, newPath: path });
    }
    if (node.children) result.push(...collectRenames(node.children, path));
  }
  return result;
}

function buildTree(files: TorrentFileEntry[]): BbFileTreeNode[] {
  const root: BbFileTreeNode = { name: '', fullPath: '', kind: 'dir', children: [] };
  const dirs = new Map<string, BbFileTreeNode>([['', root]]);
  for (const f of files) {
    const normalized = normalizePath(f.path);
    if (!normalized) continue;
    if (f.priority === undefined || f.priority === null) f.priority = 1;
    const parts = normalized.split('/');
    let path = '';
    let parent = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      path = path ? `${path}/${part}` : part;
      if (i === parts.length - 1) {
        parent.children!.push({ name: part, fullPath: path, kind: 'file', file: f });
      } else {
        let dir = dirs.get(path);
        if (!dir) {
          dir = { name: part, fullPath: path, kind: 'dir', children: [] };
          dirs.set(path, dir);
          parent.children!.push(dir);
        }
        parent = dir;
      }
    }
  }
  sortTree(root);
  return root.children ?? [];
}

function sortTree(node: BbFileTreeNode): void {
  if (!node.children) return;
  node.children.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
  node.children.forEach(sortTree);
}

function computeVisiblePaths(nodes: BbFileTreeNode[], query: string): Set<string> {
  const visible = new Set<string>();
  for (const node of nodes) markVisible(node, query, visible);
  return visible;
}

function markVisible(node: BbFileTreeNode, query: string, visible: Set<string>): boolean {
  const selfMatches = node.name.toLowerCase().includes(query);
  let childVisible = false;
  for (const child of node.children ?? []) {
    if (markVisible(child, query, visible)) childVisible = true;
  }
  if (selfMatches || childVisible) {
    visible.add(node.fullPath);
    return true;
  }
  return false;
}
