import { store } from '../state/store.js';
import { audioEngine } from '../engine/audio-engine.js';
import {
  getScheduledNotesForFile
} from '../engine/scheduler.js';
import {
  clampBottomPanelHeight,
  clampSidebarWidth,
  getToggledSidebarState,
  isMobileViewport,
  shouldAutoCloseSidebarOnSelect
} from '../utils/responsive.js';
import styleText from './app-shell.css?inline';
import htmlText from './app-shell.html?raw';

export class AppShell extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    this.render();
    
    // Subscribe to store events
    store.addEventListener('project-loaded', () => this.updateErrorAlert());
    store.addEventListener('validation-failed', () => this.updateErrorAlert());
    store.addEventListener('composition-changed', () => this.updateErrorAlert());

    // Help modal handlers
    const helpModal = this.shadowRoot!.querySelector('#help-modal') as HTMLElement;
    const closeHelpBtn = this.shadowRoot!.querySelector('#close-help') as HTMLElement;

    this.addEventListener('show-help', () => {
      helpModal.classList.add('visible');
    });

    closeHelpBtn.addEventListener('click', () => {
      helpModal.classList.remove('visible');
    });

    helpModal.addEventListener('click', (e) => {
      if (e.target === helpModal) {
        helpModal.classList.remove('visible');
      }
    });

    // Custom non-blocking dialog modal handlers
    const dialogModal = this.shadowRoot!.querySelector('#dialog-modal') as HTMLElement;
    const dialogTitle = this.shadowRoot!.querySelector('#dialog-title') as HTMLElement;
    const dialogMessage = this.shadowRoot!.querySelector('#dialog-message') as HTMLElement;
    const dialogInput = this.shadowRoot!.querySelector('#dialog-input') as HTMLInputElement;
    const dialogCancel = this.shadowRoot!.querySelector('#dialog-cancel') as HTMLElement;
    const dialogConfirm = this.shadowRoot!.querySelector('#dialog-confirm') as HTMLElement;

    let activeCallback: ((val: string | null) => void) | null = null;

    const closeDialog = (res: string | null) => {
      dialogModal.classList.remove('visible');
      if (activeCallback) {
        activeCallback(res);
        activeCallback = null;
      }
    };

    dialogCancel.addEventListener('click', () => closeDialog(null));
    dialogConfirm.addEventListener('click', () => closeDialog(dialogInput.value));
    
    dialogInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') closeDialog(dialogInput.value);
      if (e.key === 'Escape') closeDialog(null);
    });

    this.addEventListener('show-dialog', (e: any) => {
      const opts = e.detail;
      dialogTitle.textContent = opts.title || 'Notification';
      dialogMessage.textContent = opts.message || '';
      
      if (opts.showInput) {
        dialogInput.style.display = 'block';
        dialogInput.value = opts.defaultValue || '';
        setTimeout(() => {
          dialogInput.focus();
          dialogInput.select();
        }, 50);
      } else {
        dialogInput.style.display = 'none';
      }

      dialogCancel.style.display = opts.hideCancel ? 'none' : 'inline-block';
      dialogConfirm.textContent = opts.confirmText || 'OK';
      dialogCancel.textContent = opts.cancelText || 'Cancel';

      activeCallback = opts.callback || null;
      dialogModal.classList.add('visible');
    });

    // Tab switching handlers
    const tabButtons = this.shadowRoot!.querySelectorAll('.tab-btn');
    const tabPanes = this.shadowRoot!.querySelectorAll('.tab-pane');

    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const tabId = btn.getAttribute('data-tab')!;
        
        // Remove active class from all buttons and panes
        tabButtons.forEach(b => b.classList.remove('active'));
        tabPanes.forEach(p => p.classList.remove('active'));
        
        // Add active class to clicked button and target pane
        btn.classList.add('active');
        this.shadowRoot!.querySelector(`#${tabId}`)!.classList.add('active');
      });
    });

    // Handle 🧪 test triggers and Alt+T shortcut
    const handleTestFile = (path?: string) => {
      const activePath = path || store.getActiveFilePath();
      const comp = store.getComposition();
      if (!comp || !activePath) return;

      const notes = getScheduledNotesForFile(activePath, comp);
      if (notes.length > 0) {
        audioEngine.playPreview(notes);
      }
    };

    this.addEventListener('trigger-test', () => handleTestFile());
    this.addEventListener('trigger-test-file', (e: any) => handleTestFile(e.detail?.path));

    const mainContainer = this.shadowRoot!.querySelector('.main-container') as HTMLElement;
    const sidebarBackdrop = this.shadowRoot!.querySelector('#sidebar-backdrop') as HTMLElement | null;

    const closeSidebar = () => {
      mainContainer.classList.remove('sidebar-open');
    };

    const toggleSidebar = () => {
      const next = getToggledSidebarState(
        {
          sidebarOpen: mainContainer.classList.contains('sidebar-open'),
          sidebarCollapsed: mainContainer.classList.contains('sidebar-collapsed')
        },
        window.innerWidth
      );
      mainContainer.classList.toggle('sidebar-open', next.sidebarOpen);
      mainContainer.classList.toggle('sidebar-collapsed', next.sidebarCollapsed);
    };

    this.addEventListener('toggle-sidebar', toggleSidebar);
    this.addEventListener('close-sidebar', closeSidebar);
    this.addEventListener('file-selected', () => {
      if (shouldAutoCloseSidebarOnSelect(window.innerWidth)) {
        closeSidebar();
      }
    });

    if (sidebarBackdrop) {
      sidebarBackdrop.addEventListener('click', closeSidebar);
    }

    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        handleTestFile();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === 'Escape') {
        if (helpModal.classList.contains('visible')) {
          helpModal.classList.remove('visible');
        } else if (isMobileViewport(window.innerWidth) && mainContainer.classList.contains('sidebar-open')) {
          closeSidebar();
        }
      }
    });

    // Resizable Panels Handlers
    const explorerEl = this.shadowRoot!.querySelector('mdl-explorer') as HTMLElement;
    const resizerSidebar = this.shadowRoot!.querySelector('#resizer-sidebar') as HTMLElement;
    
    const bottomPanelEl = this.shadowRoot!.querySelector('.bottom-panel') as HTMLElement;
    const resizerBottom = this.shadowRoot!.querySelector('#resizer-bottom') as HTMLElement;

    // Sidebar Resizer (Horizontal) — works on both desktop sidebar and mobile overlay drawer
    if (resizerSidebar && explorerEl) {
      let isDraggingSidebar = false;
      let customSidebarWidthPx: number | null = null;

      const applySidebarWidth = (widthPx: number) => {
        customSidebarWidthPx = widthPx;
        mainContainer.style.setProperty('--explorer-width', `${widthPx}px`);
      };

      resizerSidebar.addEventListener('pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        isDraggingSidebar = true;
        resizerSidebar.setPointerCapture(e.pointerId);
        resizerSidebar.classList.add('dragging');
        mainContainer.classList.add('is-resizing');
        document.body.style.cursor = 'col-resize';
      });

      resizerSidebar.addEventListener('pointermove', (e: PointerEvent) => {
        if (!isDraggingSidebar) return;
        const rect = mainContainer.getBoundingClientRect();
        const newWidth = clampSidebarWidth(e.clientX, rect.left, window.innerWidth);
        applySidebarWidth(newWidth);
      });

      const stopSidebarDrag = (e: PointerEvent) => {
        if (isDraggingSidebar) {
          isDraggingSidebar = false;
          try { resizerSidebar.releasePointerCapture(e.pointerId); } catch {}
          resizerSidebar.classList.remove('dragging');
          mainContainer.classList.remove('is-resizing');
          document.body.style.cursor = '';
        }
      };

      resizerSidebar.addEventListener('pointerup', stopSidebarDrag);
      resizerSidebar.addEventListener('pointercancel', stopSidebarDrag);

      resizerSidebar.addEventListener('dblclick', () => {
        customSidebarWidthPx = null;
        mainContainer.style.removeProperty('--explorer-width');
      });

      window.addEventListener('resize', () => {
        if (customSidebarWidthPx === null) return;
        const clamped = clampSidebarWidth(customSidebarWidthPx, 0, window.innerWidth);
        if (clamped !== customSidebarWidthPx) {
          applySidebarWidth(clamped);
        }
      });
    }

    // Bottom Panel Resizer (Vertical)
    if (resizerBottom && bottomPanelEl) {
      let isDraggingBottom = false;

      resizerBottom.addEventListener('pointerdown', (e: PointerEvent) => {
        isDraggingBottom = true;
        resizerBottom.setPointerCapture(e.pointerId);
        resizerBottom.classList.add('dragging');
        document.body.style.cursor = 'row-resize';
      });

      resizerBottom.addEventListener('pointermove', (e: PointerEvent) => {
        if (!isDraggingBottom) return;
        const rect = this.getBoundingClientRect();
        const newHeight = clampBottomPanelHeight(rect.bottom, e.clientY, window.innerHeight);
        bottomPanelEl.style.height = `${newHeight}px`;
      });

      const stopBottomDrag = (e: PointerEvent) => {
        if (isDraggingBottom) {
          isDraggingBottom = false;
          try { resizerBottom.releasePointerCapture(e.pointerId); } catch {}
          resizerBottom.classList.remove('dragging');
          document.body.style.cursor = '';
        }
      };

      resizerBottom.addEventListener('pointerup', stopBottomDrag);
      resizerBottom.addEventListener('pointercancel', stopBottomDrag);
    }
  }

  private updateErrorAlert() {
    const errors = store.getErrors();
    const errorBar = this.shadowRoot!.querySelector('.error-bar') as HTMLElement;
    
    if (errors.length > 0) {
      errorBar.classList.add('visible');
      errorBar.innerHTML = `
        <div class="error-icon">⚠</div>
        <div class="error-msg">
          <strong>Validation Error [${errors[0].path}]:</strong> ${errors[0].message}
          ${errors.length > 1 ? ` (+${errors.length - 1} more)` : ''}
        </div>
      `;
    } else {
      errorBar.classList.remove('visible');
    }
  }

  private render() {
    this.shadowRoot!.innerHTML = `
      <style>${styleText}</style>
      ${htmlText}
    `;
  }
}

customElements.define('mdl-app', AppShell);
export default AppShell;
