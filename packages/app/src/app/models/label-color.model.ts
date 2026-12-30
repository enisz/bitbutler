/** Only the name is stored; `styles/_labels.scss` gives each a shade for light and dark themes. */
export const LABEL_COLORS = [
  'red',
  'orange',
  'amber',
  'lime',
  'green',
  'teal',
  'cyan',
  'blue',
  'indigo',
  'purple',
  'pink',
  'gray',
] as const;

export type LabelColor = (typeof LABEL_COLORS)[number];

export type LabelKind = 'tag' | 'category';

export interface StoredLabelColor {
  /** A newer version may know more colors. */
  color: string;
  updatedAt: number;
}

/** The settings row, by `<kind>_<name>`. */
export interface LabelColors {
  colors: Record<string, StoredLabelColor>;
}
