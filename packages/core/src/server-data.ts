/**
 * What the user wrote themselves for one server, in a settings row named `<Service>.<serverId>`.
 * It goes away with its server, and importing a configuration does not overwrite it.
 */
const SERVER_DATA_SERVICES = ['TorrentNotesService', 'SavedFiltersService'] as const;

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

/** Of the notes that both sides have, the newer one. */
function mergeNotes(local: Record<string, unknown>, imported: Record<string, unknown>): unknown {
  const notes = new Map(Object.entries(isPlainObject(local['notes']) ? local['notes'] : {}));
  const incoming = isPlainObject(imported['notes']) ? imported['notes'] : {};
  for (const [hash, note] of Object.entries(incoming)) {
    if (!notes.has(hash) || updatedAt(note) > updatedAt(notes.get(hash))) notes.set(hash, note);
  }
  return { notes: Object.fromEntries(notes) };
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
  if (service === 'TorrentNotesService') return mergeNotes(parseLocal(localJson), imported);
  if (service === 'SavedFiltersService') return mergeFilters(parseLocal(localJson), imported);
  return imported;
}
