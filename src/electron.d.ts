export interface ElectronDesktopStatus {
  isPackaged: boolean;
  openAtLogin: boolean;
  platform: string;
}

export interface ElectronAutoLaunchResult {
  ok: boolean;
  isPackaged: boolean;
  openAtLogin: boolean;
  message?: string;
}

export interface ElectronAPI {
  isElectron: boolean;
  platform: string;
  getDesktopStatus?: () => Promise<ElectronDesktopStatus>;
  setAutoLaunch?: (enabled: boolean) => Promise<ElectronAutoLaunchResult>;
  hideToTray?: () => Promise<boolean>;
  notifyBroadcast?: (title: string, gioPhat?: string | null) => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};
