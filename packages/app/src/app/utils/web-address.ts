/** Whether a text is an address that can be an HTTP source of a torrent. */
export function isWebAddress(text: string): boolean {
  return /^(https?|ftp):\/\/[^/?#]/i.test(text) && URL.canParse(text);
}
