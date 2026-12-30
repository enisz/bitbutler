import { Column, ColumnHeaderContextMenuEvent } from 'ag-grid-community';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { GridContextMenuService } from './grid-context-menu.service';

/** Opens the menu of a column header. A right click on a group of columns has no column. */
export function openHeaderMenu<T>(
  contextMenuService: ContextMenuService,
  gridContextMenuService: GridContextMenuService,
  event: ColumnHeaderContextMenuEvent<T>,
  openColumnPanel?: () => void,
): void {
  if (!event.column) return;
  contextMenuService.open({
    items: gridContextMenuService.buildHeaderMenu(event, openColumnPanel),
    payload: {
      colId: event.column.getId(),
      displayName: event.api.getDisplayNameForColumn(event.column as Column, 'header'),
    },
  });
}
