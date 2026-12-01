/** Uploads are not filtered by type, file size, or pixel size. */
export async function photoProblem(_file: File): Promise<string | null> {
  return null;
}

export async function firstPhotoProblem(_files: File[]): Promise<string | null> {
  return null;
}

export async function firstLogoProblem(_files: File[]): Promise<string | null> {
  return null;
}
