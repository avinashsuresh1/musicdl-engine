import { invoke } from '@tauri-apps/api/core';

let tauriPath: string | null = null;

function isTauri(): boolean {
  return typeof window !== 'undefined' && (window as any).__TAURI__ !== undefined;
}

function isAndroidWrapper(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).__WEB2ANDROID__?.invoke === 'function';
}

function invokeProjectCommand<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (isAndroidWrapper()) {
    return (window as any).__WEB2ANDROID__.invoke(command, args) as Promise<T>;
  }
  return invoke<T>(command, args);
}

/**
 * Open a project directory, recursively reading composition.yaml, instruments/, melodies/, and tracks/.
 * Returns a record of relative paths to file contents.
 */
export async function openProjectDirectory(): Promise<Record<string, string>> {
  if (!isTauri() && !isAndroidWrapper()) {
    throw new DOMException('Not running in Tauri environment', 'AbortError');
  }
  try {
    const result = await invokeProjectCommand<{ path: string, files: Record<string, string> } | null>('open_project_directory');
    if (result) {
      tauriPath = result.path;
      return result.files;
    } else {
      throw new DOMException('User aborted folder selection', 'AbortError');
    }
  } catch (err: any) {
    console.error('Tauri open folder failed:', err);
    throw err;
  }
}

/**
 * Save a record of file paths and contents back to the opened project directory.
 */
export async function saveProjectDirectory(files: Record<string, string>): Promise<void> {
  if (!isTauri() && !isAndroidWrapper()) return;
  if (!tauriPath) {
    const result = await invokeProjectCommand<{ path: string, files: Record<string, string> } | null>('open_project_directory');
    if (result) {
      tauriPath = result.path;
    } else {
      throw new Error('Save aborted: No folder selected.');
    }
  }
  await invokeProjectCommand('save_project_directory', { path: tauriPath, files });
}

/**
 * Checks if the store has a directory handle loaded.
 */
export function hasDirectoryHandle(): boolean {
  return tauriPath !== null;
}

export function getTauriPath(): string | null {
  return tauriPath;
}

export function setTauriPath(path: string | null) {
  tauriPath = path;
}

export async function renameProjectFile(oldRel: string, newRel: string): Promise<void> {
  if (!isTauri() && !isAndroidWrapper()) return;
  if (tauriPath) {
    await invokeProjectCommand('rename_file', { path: tauriPath, oldRel, newRel });
  }
}

export async function deleteProjectFile(relPath: string): Promise<void> {
  if (!isTauri() && !isAndroidWrapper()) return;
  if (tauriPath) {
    await invokeProjectCommand('delete_file', { path: tauriPath, relPath });
  }
}

export async function createNewProjectDirectory(defaultFiles: Record<string, string>): Promise<{ path: string, files: Record<string, string> } | null> {
  if (!isTauri() && !isAndroidWrapper()) return null;
  try {
    const result = await invokeProjectCommand<{ path: string, files: Record<string, string> } | null>('create_new_project_directory', { defaultFiles });
    if (result) {
      tauriPath = result.path;
      return result;
    }
    return null;
  } catch (err: any) {
    console.error('Tauri create project failed:', err);
    throw err;
  }
}
