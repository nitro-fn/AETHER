import { BrowserWindow } from 'electron';
import * as os from 'os';

export type BackdropMaterial = 'acrylic' | 'mica' | 'tabbed' | 'none';

export interface TransparencyState {
  enabled: boolean;
  opacity: number;
  material: BackdropMaterial;
}

/**
 * TransparencyEngine manages native Windows DWM composition (Acrylic / Mica)
 * and layered window opacity transitions for true window-level translucency.
 *
 * Windows / Chromium Technical Notes:
 * 1. `win.setOpacity(alpha)` adjusts the native Win32 WS_EX_LAYERED window alpha,
 *    making both the custom browser chrome AND live WebContentsView webpages
 *    genuinely translucent so the desktop wallpaper and underlying windows show through.
 * 2. `win.setBackgroundMaterial('acrylic' | 'mica' | 'tabbed' | 'none')` hooks into
 *    Windows 11 22H2+ DWM system backdrop APIs for real OS-level frosted glass blur
 *    behind the frameless window when `backgroundColor` is `#00000000`.
 * 3. Limitation: Windows DWM `setBackgroundMaterial` requires Windows 11 build 22621+
 *    and cannot be combined with `transparent: true` on some GPU drivers without
 *    disabling Aero Snap; therefore we use `backgroundColor: '#00000000'` +
 *    `setBackgroundMaterial` + `setOpacity` for full Windows Snap + Resize + Blur.
 */
export class TransparencyEngine {
  private animTimer: NodeJS.Timeout | null = null;
  private currentOpacity = 1.0;
  private win: BrowserWindow | null = null;
  private state: TransparencyState = { enabled: true, opacity: 0.94, material: 'acrylic' };
  private opaqueContent = false;

  setOpaqueContent(opaque: boolean): void {
    if (this.opaqueContent === opaque) return;
    this.opaqueContent = opaque;
    if (this.win && !this.win.isDestroyed()) this.apply(this.win, this.state, true);
  }

  getState() {
    return {
      ...this.state,
      effectiveOpacity: this.currentOpacity,
      opaqueContent: this.opaqueContent,
    };
  }

  getCapabilities() {
    const isWindows = process.platform === 'win32';
    const releaseParts = os.release().split('.').map(Number);
    const build = releaseParts[2] || 0;
    const supportsMicaAcrylic = isWindows && build >= 22621;

    return {
      platform: process.platform,
      osBuild: os.release(),
      supportsNativeOpacity: isWindows || process.platform === 'darwin',
      supportsBackgroundMaterial: supportsMicaAcrylic,
      supportedMaterials: supportsMicaAcrylic ? ['acrylic', 'mica', 'tabbed', 'none'] : ['none'],
    };
  }

  apply(win: BrowserWindow, state: TransparencyState, immediate = false): void {
    if (win.isDestroyed()) return;

    this.win = win;
    this.state = state;

    // Video pages need an opaque content surface. Window-level alpha dims the
    // video itself, so force full opacity while a video tab is active.
    const targetOpacity = this.opaqueContent
      ? 1.0
      : state.enabled
      ? Math.min(1, Math.max(0.35, state.opacity))
      : 1.0;

    // Apply Windows 11 DWM backdrop material if supported
    if (process.platform === 'win32' && typeof win.setBackgroundMaterial === 'function') {
      try {
        const material: BackdropMaterial = state.enabled ? state.material : 'none';
        win.setBackgroundMaterial(material);
      } catch {
        // Older Windows builds ignore setBackgroundMaterial
      }
    }

    if (immediate) {
      if (this.animTimer) clearInterval(this.animTimer);
      this.currentOpacity = targetOpacity;
      win.setOpacity(targetOpacity);
      return;
    }

    // Smoothly interpolate window opacity for deliberate OS-grade transitions
    if (this.animTimer) clearInterval(this.animTimer);
    const startOpacity = this.currentOpacity;
    const steps = 12;
    let step = 0;

    this.animTimer = setInterval(() => {
      if (win.isDestroyed()) {
        if (this.animTimer) clearInterval(this.animTimer);
        return;
      }
      step++;
      const t = step / steps;
      const eased = 1 - Math.pow(1 - t, 3); // cubic ease-out
      const next = startOpacity + (targetOpacity - startOpacity) * eased;
      this.currentOpacity = next;
      win.setOpacity(Number(next.toFixed(3)));

      if (step >= steps) {
        if (this.animTimer) clearInterval(this.animTimer);
        this.animTimer = null;
        this.currentOpacity = targetOpacity;
        win.setOpacity(targetOpacity);
      }
    }, 14);
  }
}

export const transparencyEngine = new TransparencyEngine();
