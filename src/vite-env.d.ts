/// <reference types="vite/client" />

declare const __WATERCOLOR_APP_VERSION__: string;
declare const __WATERCOLOR_BUILD_VERSION__: string;

interface WatercolorLaunchApi {
  assets(): void;
  ready(): void;
  fail(err: unknown): void;
  updating(label?: string): void;
  updateProgress(pct: number, label?: string): void;
  updateFailed(): void;
}

interface Window {
  watercolorLaunch?: WatercolorLaunchApi;
}
