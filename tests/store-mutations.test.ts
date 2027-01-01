import { describe, it, expect, beforeEach } from 'vitest';
import { ProjectStore, DEFAULT_PROJECT_FILES } from '../src/state/store.js';
import { parseProject } from '../src/parser/yaml-parser.js';
import { validateComposition } from '../src/parser/validator.js';

describe('store-mutations', () => {
  let store: ProjectStore;
  const baseValidFiles: Record<string, string> = {
    'composition.yaml': `
title: "Test Composition"
tempo: 100
root_frequency: 440.0
interval: 100
`,
    'instruments/synth.yaml': `
harmonics:
  - { z: 1, amplitude: 1.0 }
`,
    'melodies/lead.yaml': `
type: melody
instrument: synth
notes:
  - { pitch: 0, duration: 1 }
`,
    'tracks/melody_track.yaml': `
volume: 0.9
melodies:
  - lead
`
  };

  beforeEach(() => {
    store = new ProjectStore();
    store.loadProject(baseValidFiles);
  });

  it('should rename a file in memory and re-parse successfully', async () => {
    expect(store.getFiles()['melodies/lead.yaml']).toBeDefined();
    expect(store.getFiles()['melodies/theme.yaml']).toBeUndefined();

    // Rename file
    await store.renameFile('melodies/lead.yaml', 'melodies/theme.yaml');
    
    // Fix track reference to match rename
    store.updateFile('tracks/melody_track.yaml', `
volume: 0.9
melodies:
  - theme
`);

    expect(store.getFiles()['melodies/lead.yaml']).toBeUndefined();
    expect(store.getFiles()['melodies/theme.yaml']).toBeDefined();
    
    // Check that composition.melodies has updated keys
    expect(store.getComposition()?.melodies['theme']).toBeDefined();
    expect(store.getComposition()?.melodies['lead']).toBeUndefined();
  });

  it('should delete a file in memory and re-parse successfully', async () => {
    expect(store.getFiles()['melodies/lead.yaml']).toBeDefined();

    // Delete file
    await store.deleteFile('melodies/lead.yaml');
    
    // Clear track melodies reference to make project valid again
    store.updateFile('tracks/melody_track.yaml', `
volume: 0.9
melodies: []
`);

    expect(store.getFiles()['melodies/lead.yaml']).toBeUndefined();
    expect(store.getComposition()?.melodies['lead']).toBeUndefined();
  });

  it('should add a file in memory and re-parse successfully', async () => {
    expect(store.getFiles()['instruments/piano.yaml']).toBeUndefined();

    await store.addFile('instruments', 'piano');

    expect(store.getFiles()['instruments/piano.yaml']).toBeDefined();
    expect(store.getFiles()['instruments/piano.yaml']).toContain('harmonics:');
    expect(store.getComposition()?.instruments['piano']).toBeDefined();
  });

  it('should automatically update track references when a melody is renamed', async () => {
    expect(store.getFiles()['melodies/lead.yaml']).toBeDefined();

    // Rename file without manually updating track file
    await store.renameFile('melodies/lead.yaml', 'melodies/theme.yaml');

    // Check that track file content was automatically updated
    expect(store.getFiles()['tracks/melody_track.yaml']).toContain('theme');
    expect(store.getErrors()).toHaveLength(0);
    expect(store.getComposition()?.melodies['theme']).toBeDefined();
  });

  it('should generate valid new-project templates without deprecated melody type or note offsets', () => {
    const melodyYaml = DEFAULT_PROJECT_FILES['melodies/melody_1.yaml'];
    expect(melodyYaml).not.toContain('type:');
    expect(melodyYaml).not.toContain('offset:');

    const comp = parseProject(DEFAULT_PROJECT_FILES);
    expect(validateComposition(comp).valid).toBe(true);

    const newStore = new ProjectStore();
    newStore.loadProject(DEFAULT_PROJECT_FILES);
    expect(newStore.getErrors()).toHaveLength(0);
    expect(newStore.getComposition()?.melodies['melody_1']?.notes).toHaveLength(3);
  });

  it('should create valid new melody files without deprecated type or offset keys', async () => {
    await store.addFile('melodies', 'bridge');

    const melodyYaml = store.getFiles()['melodies/bridge.yaml'];
    expect(melodyYaml).toBeDefined();
    expect(melodyYaml).not.toContain('type:');
    expect(melodyYaml).not.toContain('offset:');
    expect(store.getErrors()).toHaveLength(0);
    expect(store.getComposition()?.melodies['bridge']?.notes).toHaveLength(1);
  });
});
