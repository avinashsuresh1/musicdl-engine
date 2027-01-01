import { describe, it, expect } from 'vitest';
import { getSingularFolderName } from '../src/utils/folder-names.js';

describe('getSingularFolderName', () => {
  it('returns correct singular labels for all MusicDL project folders', () => {
    expect(getSingularFolderName('instruments')).toBe('instrument');
    expect(getSingularFolderName('melodies')).toBe('melody');
    expect(getSingularFolderName('chords')).toBe('chord');
    expect(getSingularFolderName('tracks')).toBe('track');
  });

  it('handles generic plural and non-plural folder names', () => {
    expect(getSingularFolderName('categories')).toBe('category');
    expect(getSingularFolderName('samples')).toBe('sample');
    expect(getSingularFolderName('custom')).toBe('custom');
  });
});
