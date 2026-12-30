/**
 * What the user wrote themselves for one server, in a settings row named `<Service>.<serverId>`.
 * It goes away with its server, and importing a configuration does not overwrite it.
 */
const SERVER_DATA_SERVICES = [
  'TorrentNotesService',
  'SavedFiltersService',
  'LabelColorsService',
] as const;

export function serverDataIds(serverId: string): string[] {
  return SERVER_DATA_SERVICES.map((service) => `${service}.${serverId}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseLocal(json: string | undefined): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(json ?? '{}');
    return isPlainObject(value) ? value : {};
  } catch {
    return {};
  }
}

function updatedAt(entry: unknown): number {
  return isPlainObject(entry) && typeof entry['updatedAt'] === 'number' ? entry['updatedAt'] : 0;
}

/** Of the entries of `field` that both sides have, the newer one. */
function mergeEntries(
  field: string,
  localRow: Record<string, unknown>,
  importedRow: Record<string, unknown>,
): unknown {
  const [local, imported] = [localRow[field], importedRow[field]];
  const entries = new Map(Object.entries(isPlainObject(local) ? local : {}));
  for (const [key, entry] of Object.entries(isPlainObject(imported) ? imported : {})) {
    const known = entries.get(key);
    if (known === undefined || updatedAt(entry) > updatedAt(known)) entries.set(key, entry);
  }
  return { [field]: Object.fromEntries(entries) };
}

/** Of the filters that both sides have, the newer one; the order stays, new ones go to the end. */
function mergeFilters(local: Record<string, unknown>, imported: Record<string, unknown>): unknown {
  const byId = new Map<unknown, unknown>();
  for (const source of [local, imported]) {
    const filters: unknown[] = Array.isArray(source['filters']) ? source['filters'] : [];
    for (const filter of filters) {
      if (!isPlainObject(filter)) continue;
      const id = filter['id'];
      if (!byId.has(id) || updatedAt(filter) > updatedAt(byId.get(id))) byId.set(id, filter);
    }
  }
  return { filters: [...byId.values()] };
}

/** The value to store when `imported` meets the row that is stored here already. */
export function mergeServerData(
  service: string,
  localJson: string | undefined,
  imported: unknown,
): unknown {
  if (!isPlainObject(imported)) return imported;
  const local = parseLocal(localJson);
  if (service === 'TorrentNotesService') return mergeEntries('notes', local, imported);
  if (service === 'LabelColorsService') return mergeEntries('colors', local, imported);
  if (service === 'SavedFiltersService') return mergeFilters(local, imported);
  return imported;
}
