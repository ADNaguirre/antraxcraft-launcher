export {};

declare global {
  interface Window {
    antrax: {
      getStatus: () => Promise<{stage: string; message: string; gameVersion: string; loader: string; java: string; loggedIn: boolean; playerName: string | null; launcherVersion: string; server: string}>;
      login: () => Promise<{ok: boolean; name?: string; message: string}>;
      logout: () => Promise<boolean>;
      play: () => Promise<{ok: boolean; message: string}>;
      openDiscord: () => Promise<boolean>;
      openApp: () => Promise<boolean>;
      openLogs: () => Promise<boolean>;
      getServerStatus: () => Promise<{online: boolean; players?: number; max?: number; version?: string; latencyMs?: number; sample?: string[]}>;
      getSettings: () => Promise<{ramGb: number; windowMode: 'fullscreen' | 'windowed'; performance: 'normal' | 'modest'; presence: boolean; presenceAvailable: boolean; options: number[]; recommendedGb: number; totalGb: number}>;
      setSettings: (patch: {ramGb?: number; windowMode?: 'fullscreen' | 'windowed'; performance?: 'normal' | 'modest'; presence?: boolean}) => Promise<{ramGb: number; windowMode: 'fullscreen' | 'windowed'; performance: 'normal' | 'modest'; presence: boolean; presenceAvailable: boolean; options: number[]; recommendedGb: number; totalGb: number}>;
      repair: () => Promise<{ok: boolean; message: string}>;
      copyReport: () => Promise<boolean>;
      skinsList: () => Promise<{id: string; name: string; variant: 'classic' | 'slim'; sha1: string; addedAt: number; dataUrl: string}[]>;
      skinsAdd: (payload: {name: string; variant: 'classic' | 'slim'; base64: string}) => Promise<{ok: true; duplicate: boolean; entry: {id: string; name: string; variant: 'classic' | 'slim'; sha1: string; addedAt: number; dataUrl: string}} | {ok: false; message: string}>;
      skinsRemove: (id: string) => Promise<boolean>;
      skinsCurrent: () => Promise<{ok: true; variant: 'classic' | 'slim'; dataUrl: string} | {ok: false; message: string}>;
      skinsImportCurrent: () => Promise<{ok: true; duplicate: boolean; entry: {id: string; name: string; variant: 'classic' | 'slim'; sha1: string; addedAt: number; dataUrl: string}} | {ok: false; message: string}>;
      skinsApply: (payload: {id: string; variant?: 'classic' | 'slim'}) => Promise<{ok: boolean; message: string}>;
      skinsDownload: (payload: {base64: string; suggestedName?: string}) => Promise<{ok: boolean; message: string}>;
      newsList: () => Promise<{items: {id: string; date: string; title: string; body: string; images: {dataUrl: string}[]; videoId: string | null}[]; error: string | null; fromCache: boolean}>;
      minimizeWindow: () => Promise<boolean>;
      closeWindow: () => Promise<boolean>;
      getWhatsNew: () => Promise<{version: string; notes: {version: string; title: string; items: string[]}[]} | null>;
      markWhatsNewSeen: () => Promise<boolean>;
      getUpdate: () => Promise<{state: 'idle' | 'checking' | 'downloading' | 'ready' | 'uptodate' | 'error' | 'disabled'; version?: string; percent?: number; detail?: string}>;
      checkUpdate: () => Promise<{state: 'idle' | 'checking' | 'downloading' | 'ready' | 'uptodate' | 'error' | 'disabled'; version?: string; percent?: number; detail?: string}>;
      installUpdate: () => Promise<{ok: boolean; message: string}>;
      onUpdate: (callback: (data: {state: 'idle' | 'checking' | 'downloading' | 'ready' | 'uptodate' | 'error' | 'disabled'; version?: string; percent?: number; detail?: string}) => void) => () => void;
      onProgress: (callback: (data: {stage: string; message: string; percent?: number; action?: string}) => void) => () => void;
    }
  }
}
