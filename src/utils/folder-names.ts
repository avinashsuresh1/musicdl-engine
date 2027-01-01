export function getSingularFolderName(folder: string): string {
  const known: Record<string, string> = {
    instruments: 'instrument',
    melodies: 'melody',
    chords: 'chord',
    tracks: 'track'
  };

  if (known[folder]) {
    return known[folder];
  }
  if (folder.endsWith('ies')) {
    return folder.slice(0, -3) + 'y';
  }
  if (folder.endsWith('s')) {
    return folder.slice(0, -1);
  }
  return folder;
}
