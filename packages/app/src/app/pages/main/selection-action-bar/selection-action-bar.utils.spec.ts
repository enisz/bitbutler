import { faFolder, faPlay } from '@fortawesome/free-solid-svg-icons';
import { ContextMenuEntry } from '../grid/context-menu/context-menu.types';
import { toTabletActions } from './selection-action-bar';

const item = (id: string, extra: object = {}): ContextMenuEntry => ({
  kind: 'item',
  id,
  label: `label.${id}`,
  ...extra,
});
const submenu = (id: string, children: ContextMenuEntry[]): ContextMenuEntry => ({
  kind: 'submenu',
  id,
  label: `label.${id}`,
  children,
});

const menu: ContextMenuEntry[] = [
  item('control.start', { icon: faPlay }),
  item('control.stop'),
  item('control.forceResume'),
  { kind: 'divider' },
  item('torrent.details'),
  item('torrent.properties'),
  submenu('files', [
    item('files.setSavePath', { icon: faFolder }),
    item('files.exportFile', { disabled: true, tooltip: 'why' }),
  ]),
  submenu('queue', [item('queue.moveTop'), item('queue.moveUp')]),
  submenu('copy', [item('torrent.copyCellValue'), item('torrent.copyName')]),
  submenu('row.pin', [item('row.pinToTop')]),
  submenu('maintenance', [submenu('nested', [item('maintenance.forceRecheck')])]),
  item('files.remove', { variant: 'danger' }),
];

describe('toTabletActions', () => {
  const run = vi.fn();
  const base = {
    start: { id: 'start', labelKey: 'start' },
    stop: { id: 'stop', labelKey: 'stop' },
    delete: { id: 'delete', labelKey: 'delete', danger: true },
  };
  const actions = () => toTabletActions(menu, run, base);

  it('lists Start, Stop, force resume, the submenus as groups, properties, then Delete', () => {
    expect(actions().map((a) => a.id)).toEqual([
      'start',
      'stop',
      'control.forceResume',
      'files',
      'queue',
      'maintenance',
      'copy',
      'torrent.properties',
      'delete',
    ]);
  });

  it('a group holds its submenu entries, keeping icon, disabled state and tooltip', () => {
    const files = actions().find((a) => a.id === 'files')!;
    expect(files.labelKey).toBe('label.files');
    expect(files.groups![0].actions).toEqual([
      expect.objectContaining({
        id: 'files.setSavePath',
        labelKey: 'label.files.setSavePath',
        icon: faFolder,
      }),
      expect.objectContaining({ id: 'files.exportFile', disabled: true, titleKey: 'why' }),
    ]);
  });

  it('leaves out the grid only copy entry and the row pins, and turns a nested submenu into a headed section', () => {
    const copy = actions().find((a) => a.id === 'copy')!;
    expect(copy.groups!.flatMap((g) => g.actions.map((a) => a.id))).toEqual(['torrent.copyName']);
    const maintenance = actions().find((a) => a.id === 'maintenance')!;
    expect(maintenance.groups).toEqual([
      expect.objectContaining({
        labelKey: 'label.nested',
        actions: [expect.objectContaining({ id: 'maintenance.forceRecheck' })],
      }),
    ]);
  });

  it('runs the menu entry', () => {
    actions().find((a) => a.id === 'control.forceResume')!.run!();
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ id: 'control.forceResume' }));
  });
});
