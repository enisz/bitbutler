import {
  IconDefinition,
  faFile,
  faFileAudio,
  faFileCode,
  faFileCsv,
  faFileExcel,
  faFileImage,
  faFileLines,
  faFilePdf,
  faFilePowerpoint,
  faFileVideo,
  faFileWord,
  faFileZipper,
} from '@fortawesome/free-solid-svg-icons';
import mime from 'mime';
import { FileType, fileTypeOf, withoutIncompleteEnding } from '../../utils/file-types';

/** Files with an icon of their own; the others get the one of their type. */
const MIME_ICON_MAP: Record<string, IconDefinition> = {
  // Documents
  'application/pdf': faFilePdf,
  'application/msword': faFileWord,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': faFileWord,
  'application/vnd.oasis.opendocument.text': faFileWord,

  // Spreadsheets / data tables
  'application/vnd.ms-excel': faFileExcel,
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': faFileExcel,
  'application/vnd.oasis.opendocument.spreadsheet': faFileExcel,
  'text/csv': faFileCsv,
  'text/tab-separated-values': faFileCsv,

  // Presentations
  'application/vnd.ms-powerpoint': faFilePowerpoint,
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': faFilePowerpoint,
  'application/vnd.oasis.opendocument.presentation': faFilePowerpoint,

  // Archives / compressed files
  'application/zip': faFileZipper,
  'application/x-7z-compressed': faFileZipper,
  'application/vnd.rar': faFileZipper,
  'application/x-rar-compressed': faFileZipper,
  'application/x-tar': faFileZipper,
  'application/gzip': faFileZipper,
  'application/x-gzip': faFileZipper,
  'application/x-bzip2': faFileZipper,
  'application/x-bittorrent': faFileZipper,

  // Code / markup / config
  'application/json': faFileCode,
  'application/xml': faFileCode,
  'application/javascript': faFileCode,
  'text/javascript': faFileCode,
  'text/html': faFileCode,
  'text/css': faFileCode,
};

export const TYPE_ICON_MAP: Record<FileType, IconDefinition> = {
  video: faFileVideo,
  audio: faFileAudio,
  image: faFileImage,
  document: faFileLines,
  archive: faFileZipper,
  other: faFile,
};

/**
 * Resolves a file name to its corresponding Font Awesome icon based on its ending.
 */
export function getFileIcon(fileName: string): IconDefinition {
  const mimeType = mime.getType(withoutIncompleteEnding(fileName));
  return (mimeType && MIME_ICON_MAP[mimeType]) || TYPE_ICON_MAP[fileTypeOf(fileName)];
}
