import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  MOBILE_BREAKPOINT_PX,
  COMPACT_BREAKPOINT_PX,
  isMobileViewport,
  isCompactViewport,
  getVisualizerMetrics,
  clampSidebarWidth,
  clampBottomPanelHeight,
  getToggledSidebarState,
  shouldAutoCloseSidebarOnSelect
} from '../src/utils/responsive.js';

const rootDir = resolve(import.meta.dirname, '..');
const readProjectFile = (relPath: string) =>
  readFileSync(resolve(rootDir, relPath), 'utf8');

describe('responsive utilities', () => {
  describe('viewport breakpoints', () => {
    it('classifies mobile viewports inclusively at 768px boundary', () => {
      expect(MOBILE_BREAKPOINT_PX).toBe(768);
      expect(isMobileViewport(320)).toBe(true);
      expect(isMobileViewport(767)).toBe(true);
      expect(isMobileViewport(768)).toBe(true);
      expect(isMobileViewport(769)).toBe(false);
      expect(isMobileViewport(1440)).toBe(false);
    });

    it('classifies compact viewports inclusively at 640px boundary', () => {
      expect(COMPACT_BREAKPOINT_PX).toBe(640);
      expect(isCompactViewport(320)).toBe(true);
      expect(isCompactViewport(640)).toBe(true);
      expect(isCompactViewport(641)).toBe(false);
    });
  });

  describe('getVisualizerMetrics', () => {
    it('returns compact zoom and lane height on phone screens', () => {
      expect(getVisualizerMetrics(320)).toEqual({ zoomX: 28, laneHeight: 38 });
      expect(getVisualizerMetrics(640)).toEqual({ zoomX: 28, laneHeight: 38 });
    });

    it('returns default zoom and lane height above compact breakpoint', () => {
      expect(getVisualizerMetrics(641)).toEqual({ zoomX: 40, laneHeight: 45 });
      expect(getVisualizerMetrics(1440)).toEqual({ zoomX: 40, laneHeight: 45 });
    });
  });

  describe('getToggledSidebarState', () => {
    it('toggles drawer open state on mobile including exact 768px boundary', () => {
      const opened = getToggledSidebarState(
        { sidebarOpen: false, sidebarCollapsed: false },
        768
      );
      expect(opened).toEqual({ sidebarOpen: true, sidebarCollapsed: false });

      const closed = getToggledSidebarState(opened, 375);
      expect(closed).toEqual({ sidebarOpen: false, sidebarCollapsed: false });
    });

    it('toggles desktop collapsed state above 768px without mutating drawer flag', () => {
      const collapsed = getToggledSidebarState(
        { sidebarOpen: true, sidebarCollapsed: false },
        769
      );
      expect(collapsed).toEqual({ sidebarOpen: true, sidebarCollapsed: true });

      const expanded = getToggledSidebarState(collapsed, 1440);
      expect(expanded).toEqual({ sidebarOpen: true, sidebarCollapsed: false });
    });
  });

  describe('shouldAutoCloseSidebarOnSelect', () => {
    it('auto-closes drawer on mobile and keeps sidebar open on desktop', () => {
      expect(shouldAutoCloseSidebarOnSelect(320)).toBe(true);
      expect(shouldAutoCloseSidebarOnSelect(768)).toBe(true);
      expect(shouldAutoCloseSidebarOnSelect(769)).toBe(false);
    });
  });

  describe('clampSidebarWidth', () => {
    it('clamps desktop width between 160px and min(70% viewport, viewport - 160px)', () => {
      expect(clampSidebarWidth(50, 0, 1200)).toBe(160);
      expect(clampSidebarWidth(480, 0, 1200)).toBe(480);
      expect(clampSidebarWidth(1000, 0, 1200)).toBe(840);
      expect(clampSidebarWidth(1000, 0, 900)).toBe(630);
    });

    it('clamps mobile drawer width up to 92% of viewport width', () => {
      expect(clampSidebarWidth(50, 0, 375)).toBe(160);
      expect(clampSidebarWidth(260, 0, 375)).toBe(260);
      expect(clampSidebarWidth(370, 0, 375)).toBeCloseTo(345, 2);
      expect(clampSidebarWidth(200, 0, 280)).toBe(200);
      expect(clampSidebarWidth(280, 0, 280)).toBeCloseTo(257.6, 2);
      expect(clampSidebarWidth(20, 0, 280)).toBe(140);
    });
  });

  describe('clampBottomPanelHeight', () => {
    it('uses lower minimum height and 55% max on short landscape phone screens', () => {
      expect(clampBottomPanelHeight(375, 360, 375)).toBe(72);
      expect(clampBottomPanelHeight(375, 200, 375)).toBe(175);
      expect(clampBottomPanelHeight(375, 0, 375)).toBeCloseTo(206.25, 2);
    });

    it('clamps between 96px and 60% height on standard portrait and desktop screens', () => {
      expect(clampBottomPanelHeight(844, 830, 844)).toBe(96);
      expect(clampBottomPanelHeight(844, 600, 844)).toBe(244);
      expect(clampBottomPanelHeight(844, 0, 844)).toBeCloseTo(506.4, 2);
    });
  });
});

describe('mobile integration wiring', () => {
  it('configures viewport-fit cover and dynamic viewport height in index.html', () => {
    const html = readProjectFile('index.html');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('height: 100dvh;');
    expect(html).toContain('overscroll-behavior: none;');
  });

  it('wires mobile drawer backdrop, auto-close on select, and test preview listeners in app-shell', () => {
    const html = readProjectFile('src/components/app-shell.html');
    const ts = readProjectFile('src/components/app-shell.ts');
    const css = readProjectFile('src/components/app-shell.css');

    expect(html).toContain('id="sidebar-backdrop"');
    expect(ts).toContain("this.addEventListener('trigger-test'");
    expect(ts).toContain("this.addEventListener('trigger-test-file'");
    expect(ts).toContain("this.addEventListener('file-selected'");
    expect(ts).toContain("this.addEventListener('close-sidebar'");
    expect(css).toContain('touch-action: none;');
    expect(css).toContain('env(safe-area-inset-top)');
    expect(css).toContain('--explorer-width:');
    expect(css).toContain('left: min(var(--explorer-width), 92vw);');
    expect(css).not.toMatch(/mdl-explorer\s*\{[^}]*!important/);
    expect(ts).toContain("mainContainer.style.setProperty('--explorer-width'");
    expect(ts).toContain("resizerSidebar.addEventListener('dblclick'");
  });

  it('prevents iOS auto-zoom and autocorrect on mobile editable inputs', () => {
    const editorHtml = readProjectFile('src/components/code-editor.html');
    const editorCss = readProjectFile('src/components/code-editor.css');
    const toolbarHtml = readProjectFile('src/components/toolbar.html');
    const toolbarCss = readProjectFile('src/components/toolbar.css');

    expect(editorHtml).toContain('autocapitalize="off"');
    expect(editorHtml).toContain('autocomplete="off"');
    expect(editorHtml).toContain('autocorrect="off"');
    expect(editorCss).toContain('font-size: 1rem;');
    expect(toolbarHtml).toContain('inputmode="numeric"');
    expect(toolbarHtml).toContain('inputmode="decimal"');
    expect(toolbarCss).toContain('font-size: 1rem;');
  });

  it('aligns visualizer ruler and lanes using the shared --lane-header-width variable', () => {
    const css = readProjectFile('src/components/visualizer.css');
    const ts = readProjectFile('src/components/visualizer.ts');

    expect(css).toContain('--lane-header-width:');
    expect(css).toContain('display: flex;');
    expect(ts).toContain('calc(var(--lane-header-width) + ${gridWidth}px)');
    expect(ts).not.toContain('gridWidth + 120');
  });
});
