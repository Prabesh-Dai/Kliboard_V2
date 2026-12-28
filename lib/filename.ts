const EXTENSION = /\.[a-z0-9]{1,10}$/i;

export function splitFilename(filename: string): { base: string; extension: string } {
  const at = EXTENSION.exec(filename)?.index || filename.length;
  return { base: filename.slice(0, at), extension: filename.slice(at) };
}

export function withBaseName(filename: string, name: string): string {
  const { extension } = splitFilename(filename);
  const typedExtension =
    name.length > extension.length && name.toLowerCase().endsWith(extension.toLowerCase());
  const base = typedExtension ? name.slice(0, name.length - extension.length) : name;
  return `${base.trim()}${extension}`;
}
