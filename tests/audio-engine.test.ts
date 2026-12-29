import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AudioEngine } from '../src/engine/audio-engine.js';
import type { ScheduledNote } from '../src/types/music.js';

const sampleNote: ScheduledNote = {
  frequency: 440,
  startTime: 0,
  duration: 0.2,
  volume: 0.8,
  instrument: {
    name: 'sine',
    harmonics: [{ z: 1, amplitude: 1.0 }]
  }
};

function createMockAudioContext() {
  const events: string[] = [];
  const sources: { stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn>; onended: (() => void) | null }[] = [];

  class MockAudioContext {
    sampleRate = 44100;
    currentTime = 0;
    state: 'suspended' | 'running' = 'suspended';
    destination = {};

    async resume() {
      events.push('resume:start');
      await Promise.resolve();
      this.state = 'running';
      events.push('resume:done');
    }

    createGain() {
      return {
        gain: { setValueAtTime: vi.fn() },
        connect: vi.fn()
      };
    }

    createBuffer(_channels: number, length: number, sampleRate: number) {
      return {
        length,
        sampleRate,
        copyToChannel: vi.fn()
      };
    }

    createBufferSource() {
      const idx = sources.length;
      const src = {
        buffer: null as any,
        onended: null as (() => void) | null,
        connect: vi.fn(),
        start: vi.fn(() => events.push(`start:${idx}`)),
        stop: vi.fn(() => events.push(`stop:${idx}`)),
        disconnect: vi.fn()
      };
      sources.push(src);
      return src;
    }
  }

  return { MockAudioContext, events, sources };
}

describe('AudioEngine preview playback', () => {
  const originalWindow = (globalThis as any).window;

  beforeEach(() => {
    (globalThis as any).window = {
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout
    };
  });

  afterEach(() => {
    (globalThis as any).window = originalWindow;
  });

  it('awaits AudioContext resume before starting preview playback', async () => {
    const { MockAudioContext, events, sources } = createMockAudioContext();
    (globalThis as any).window.AudioContext = MockAudioContext;

    const engine = new AudioEngine();
    await engine.playPreview([sampleNote]);

    expect(events).toEqual(['resume:start', 'resume:done', 'start:0']);
    expect(sources[0].start).toHaveBeenCalledTimes(1);
  });

  it('stops previous preview before starting a new one and on stop()', async () => {
    const { MockAudioContext, sources } = createMockAudioContext();
    (globalThis as any).window.AudioContext = MockAudioContext;

    const engine = new AudioEngine();
    await engine.playPreview([sampleNote]);
    await engine.playPreview([sampleNote]);

    expect(sources).toHaveLength(2);
    expect(sources[0].stop).toHaveBeenCalledTimes(1);
    expect(sources[1].start).toHaveBeenCalledTimes(1);

    await engine.stop();
    expect(sources[1].stop).toHaveBeenCalledTimes(1);
  });

  it('returns cleanly when AudioContext is unavailable', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const engine = new AudioEngine();
    await expect(engine.playPreview([sampleNote])).resolves.toBeUndefined();
    errorSpy.mockRestore();
  });
});
