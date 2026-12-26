/** The translation key for how many torrents use a tag or a category. */
export const usageKey = (count: number): string => {
  if (count === 0) return 'components.manager-list.usage-none';
  return count === 1 ? 'components.manager-list.usage-one' : 'components.manager-list.usage';
};
