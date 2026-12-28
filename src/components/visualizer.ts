import { store } from '../state/store.js';
import { getVisualizerMetrics } from '../utils/responsive.js';
import styleText from './visualizer.css?inline';

export class Visualizer extends HTMLElement {
  private zoomX = 40; // px per beat
  private maxBeats = 16;
  private laneHeight = 45; // height of each track lane
  private currentBeat = 0;
  private playheadEl: HTMLElement | null = null;
  private cachedBlocks: { el: HTMLElement; offset: number; end: number; active: boolean }[] = [];
  private onResize = () => {
    const metrics = getVisualizerMetrics(window.innerWidth);
    if (metrics.zoomX !== this.zoomX || metrics.laneHeight !== this.laneHeight) {
      this.zoomX = metrics.zoomX;
      this.laneHeight = metrics.laneHeight;
      this.refresh();
      this.cacheNoteBlocks();
      this.updatePlayhead();
    }
  };

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    const metrics = getVisualizerMetrics(typeof window !== 'undefined' ? window.innerWidth : 1024);
    this.zoomX = metrics.zoomX;
    this.laneHeight = metrics.laneHeight;
    this.render();
    this.cacheNoteBlocks();
    this.setupListeners();
    window.addEventListener('resize', this.onResize);
  }

  disconnectedCallback() {
    window.removeEventListener('resize', this.onResize);
  }

  private cacheNoteBlocks() {
    this.playheadEl = this.shadowRoot!.querySelector('.playhead');
    const elements = this.shadowRoot!.querySelectorAll('.note-block');
    this.cachedBlocks = Array.from(elements).map(el => {
      const offset = parseFloat(el.getAttribute('data-offset') || '0');
      const duration = parseFloat(el.getAttribute('data-duration') || '0');
      return {
        el: el as HTMLElement,
        offset,
        end: offset + duration,
        active: false
      };
    });
  }

  private updatePlayhead() {
    if (!this.playheadEl) {
      this.playheadEl = this.shadowRoot!.querySelector('.playhead');
    }
    if (this.playheadEl) {
      this.playheadEl.style.transform = `translateX(${this.currentBeat * this.zoomX}px)`;
    }
  }

  private setupListeners() {
    store.addEventListener('project-loaded', () => {
      this.refresh();
      this.cacheNoteBlocks();
      this.updatePlayhead();
    });

    store.addEventListener('composition-changed', () => {
      this.refresh();
      this.cacheNoteBlocks();
      this.updatePlayhead();
    });
    
    let lastBeatStep = -1;
    store.addEventListener('cursor-changed', (e: any) => {
      const beat = e.detail.beat;
      this.currentBeat = beat;
      this.updatePlayhead();

      const currentBeatStep = Math.floor(beat * 10);
      if (currentBeatStep !== lastBeatStep) {
        lastBeatStep = currentBeatStep;
        for (let i = 0; i < this.cachedBlocks.length; i++) {
          const item = this.cachedBlocks[i];
          const isActive = beat >= item.offset && beat < item.end;
          if (item.active !== isActive) {
            item.active = isActive;
            if (isActive) {
              item.el.classList.add('active');
            } else {
              item.el.classList.remove('active');
            }
          }
        }
      }
    });
  }

  private refresh() {
    this.render();
  }

  private calculateMaxBeats(): number {
    const comp = store.getComposition();
    if (!comp) return 16;

    let max = 16;
    for (const track of comp.tracks) {
      if (track.melodies) {
        for (const melRef of track.melodies) {
          const melName = typeof melRef === 'string' ? melRef : melRef.name;
          const offsetShift = typeof melRef === 'string' ? 0 : (melRef.offset ?? 0);
          const mel = comp.melodies[melName];
          if (mel) {
            let currentMelodyBeat = offsetShift;
            for (const note of mel.notes) {
              currentMelodyBeat += note.duration;
              if (currentMelodyBeat > max) max = currentMelodyBeat;
            }
          }
        }
      }
      if (track.chords && comp.chords) {
        for (const chordRef of track.chords) {
          const end = chordRef.offset + chordRef.duration;
          if (end > max) max = end;
        }
      }
    }
    return Math.ceil((max + 4) / 4) * 4;
  }

  private render() {
    const comp = store.getComposition();
    if (!comp) {
      this.shadowRoot!.innerHTML = `
        <style>
          :host {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100%;
            color: var(--text-muted, #8e8e93);
            font-size: 14px;
          }
        </style>
        <div>No project loaded</div>
      `;
      return;
    }

    this.maxBeats = this.calculateMaxBeats();
    const gridWidth = this.maxBeats * this.zoomX;

    // 1. Generate Ruler ticks
    let rulerTicksHtml = '';
    for (let i = 0; i < this.maxBeats; i++) {
      const isBar = i % 4 === 0;
      rulerTicksHtml += `
        <div class="ruler-tick ${isBar ? 'bar-tick' : ''}" style="left: ${i * this.zoomX}px; width: ${this.zoomX}px;">
          <span>${i + 1}</span>
        </div>
      `;
    }

    // 2. Generate Lanes and Note blocks
    let lanesHtml = '';
    comp.tracks.forEach(track => {
      let notesHtml = '';
      
      if (track.melodies) {
        track.melodies.forEach(melRef => {
          const melName = typeof melRef === 'string' ? melRef : melRef.name;
          const offsetShift = typeof melRef === 'string' ? 0 : (melRef.offset ?? 0);
          const melody = comp.melodies[melName];
          if (!melody) return;

          let currentBeat = offsetShift;
          melody.notes.forEach((note: any) => {
            const noteOffset = currentBeat;
            currentBeat += note.duration;
            if (note.pitch === 'rest') return;

            const absoluteOffset = noteOffset;
            const left = absoluteOffset * this.zoomX;
            const width = note.duration * this.zoomX;
            
            // Color coding based on pitch step (hue shift)
            const pitchColor = `hsl(${(180 + (note.pitch * 15)) % 360}, 80%, 55%)`;

            notesHtml += `
              <div class="note-block" 
                   style="left: ${left}px; width: ${width}px; background: ${pitchColor}; --color-glow: ${pitchColor};"
                   data-offset="${absoluteOffset}" 
                   data-duration="${note.duration}">
                <span class="note-label">${note.pitch}</span>
              </div>
            `;
          });
        });
      }

      if (track.chords && comp.chords) {
        track.chords.forEach(chordRef => {
          const chord = comp.chords![chordRef.name];
          if (!chord) return;

          chord.pitches.forEach(pitch => {
            const left = chordRef.offset * this.zoomX;
            const width = chordRef.duration * this.zoomX;
            
            // Color coding based on pitch step (hue shift)
            const pitchColor = `hsl(${(180 + (pitch * 15)) % 360}, 80%, 55%)`;

            notesHtml += `
              <div class="note-block" 
                   style="left: ${left}px; width: ${width}px; background: ${pitchColor}; --color-glow: ${pitchColor};"
                   data-offset="${chordRef.offset}" 
                   data-duration="${chordRef.duration}">
                <span class="note-label">${pitch}</span>
              </div>
            `;
          });
        });
      }

      lanesHtml += `
        <div class="lane-row" style="height: ${this.laneHeight}px;">
          <div class="lane-header">
            <span class="lane-name">${track.name}</span>
            <span class="lane-vol">${Math.round(track.volume * 100)}%</span>
          </div>
          
          <div class="lane-timeline" style="width: ${gridWidth}px;">
            <!-- Vertical grid cell ticks -->
            ${Array.from({ length: this.maxBeats }).map((_, idx) => {
              const isBar = idx % 4 === 0;
              return `<div class="grid-tick-line ${isBar ? 'bar-line' : ''}" style="left: ${idx * this.zoomX}px; width: ${this.zoomX}px;"></div>`;
            }).join('')}
            
            ${notesHtml}
          </div>
        </div>
      `;
    });

    const containerWidth = `calc(var(--lane-header-width) + ${gridWidth}px)`;

    this.shadowRoot!.innerHTML = `
      <style>${styleText}</style>
      
      <div class="visualizer-header">Playback Visualizer</div>
      
      <div class="scrollable-area">
        <div class="ruler" style="width: ${containerWidth};">
          <div class="ruler-left-padding"></div>
          <div class="ruler-ticks" style="width: ${gridWidth}px;">
            ${rulerTicksHtml}
          </div>
        </div>
        
        <div class="lanes-scroll-container" style="width: ${containerWidth};">
          <div class="playhead"></div>
          ${lanesHtml}
        </div>
      </div>
    `;
  }
}

customElements.define('mdl-visualizer', Visualizer);
export default Visualizer;
