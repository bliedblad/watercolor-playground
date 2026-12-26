import type { ReadonlySignal } from '@preact/signals';
import type { JSX } from 'preact';
import type { WatercolorEngine } from '../engine/Engine';

// Panel tools (text, shape, fill, ...) drive the engine themselves while active.
// Each is a store class implementing PanelTool, plus an options component rendered
// inside the tool fly-out; `app/registry.ts` lists them. Adding a tool is one folder
// and one registry entry.

/** Pointer events on the paper, forwarded to the active panel tool by <Paper/>. `uv` is document space. */
export interface PaperGesture {
  down?(e: PointerEvent, uv: [number, number]): void;
  move?(e: PointerEvent, uv: [number, number]): void;
  up?(e: PointerEvent, uv: [number, number]): void;
  cancel?(e: PointerEvent): void;
  /** The pointer left the paper (moved onto a panel or off the window). */
  leave?(): void;
}

export interface PanelTool {
  readonly id: string;
  readonly active: ReadonlySignal<boolean>;
  /** Drawing / filling in progress. */
  readonly busy: ReadonlySignal<boolean>;
  /** Short status line shown in the tool fly-out. */
  readonly status: ReadonlySignal<string>;
  activate(): void;
  deactivate(): void;
  /** Stop whatever is in progress. Returns whether anything was stopped. */
  stop(): boolean;
  readonly gesture?: PaperGesture;
}

export interface ToolContext {
  engine: WatercolorEngine;
}

export interface PanelToolDef<T extends PanelTool = PanelTool> {
  id: string;
  label: string;
  /** Keyboard shortcut (single letter). */
  key: string;
  hint: string;
  /** One-line description shown under the tool picker. */
  sub: string;
  /** Icon name (see ui/Icon.tsx). */
  icon: string;
  create(ctx: ToolContext): T;
  Panel: (props: { tool: T }) => JSX.Element;
}

/** Erases the store type so differently typed tools fit one registry array. */
export const defineTool = <T extends PanelTool>(d: PanelToolDef<T>) => d as unknown as PanelToolDef;
