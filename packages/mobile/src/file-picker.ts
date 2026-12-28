export interface PickedFile {
  name: string;
  data: Uint8Array;
}

/** Opens the system's file picker through a file input. Undefined when it was closed. */
export async function pickFile(document: Document): Promise<PickedFile | undefined> {
  // No `accept`: Android does not know the .bbc type and would gray the files out.
  const input = document.createElement('input');
  input.type = 'file';
  input.hidden = true;
  document.body.append(input);

  try {
    const file = await new Promise<File | undefined>((resolve) => {
      input.addEventListener('change', () => resolve(input.files?.[0]));
      input.addEventListener('cancel', () => resolve(undefined));
      input.click();
    });
    return file && { name: file.name, data: new Uint8Array(await file.arrayBuffer()) };
  } finally {
    input.remove();
  }
}
