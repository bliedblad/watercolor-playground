import type { Tool } from '../engine/Engine';
import { FillPanel } from '../fill/FillPanel';
import { FillStore } from '../fill/FillStore';
import { ShapePanel } from '../shapes/ShapePanel';
import { ShapeStore } from '../shapes/ShapeStore';
import { TextPanel } from '../text/TextPanel';
import { TextStore } from '../text/TextStore';
import { defineTool, type PanelToolDef } from './tools';

/** The engine's own tools, in toolbar order. `sub` is the fly-out description under the picker. */
export const ENGINE_TOOLS: { id: Tool; label: string; key: string; hint: string; sub: string }[] = [
  { id: 'brush', label: 'Brush', key: 'B', hint: 'Wet paint: pigment and water',
    sub: 'Wet paint: lays the current pigment and water with the selected stroke. Pressure and speed shape the mark.' },
  { id: 'water', label: 'Water', key: 'W', hint: 'Clear water: wets paper, moves paint',
    sub: 'Clear water: wets the paper and moves wet paint with the selected stroke.' },
  { id: 'pen', label: 'Pen', key: 'P', hint: 'Ink line in the current colour',
    sub: 'Draws a crisp ink line in the current pigment. Stylus pressure changes width and density; the ink is faintly wet so it can feather.' },
  { id: 'lift', label: 'Lift', key: 'L', hint: 'Blot with a tissue: lifts wet paint',
    sub: 'Blot with a tissue: lifts wet paint and soaks up water. Pressure widens the blot.' },
];

/** Tools whose options live in the tool fly-out and that drive the engine themselves. To add one, append it here. */
export const PANEL_TOOLS: PanelToolDef[] = [
  defineTool<TextStore>({
    id: 'text', label: 'Text', key: 'T', icon: 'text',
    hint: 'Write a line of text, drawn slowly with the current brush',
    sub: 'Tap the paper to write there. Each letter is drawn stroke by stroke with the current brush and pigment.',
    create: ({ engine }) => new TextStore(engine), Panel: TextPanel,
  }),
  defineTool<ShapeStore>({
    id: 'shape', label: 'Shape', key: 'G', icon: 'shape',
    hint: 'Drag a line, arrow, rectangle, ellipse, polygon or star, drawn slowly with the current brush',
    sub: 'Drag a box on the paper; when you let go the outline is drawn stroke by stroke with the current brush and pigment.',
    create: ({ engine }) => new ShapeStore(engine), Panel: ShapePanel,
  }),
  defineTool<FillStore>({
    id: 'fill', label: 'Fill', key: 'K', icon: 'fill',
    hint: 'Tap an area to flood it with a wash of the current pigment',
    sub: 'Tap an area of the paper; a wash of the current pigment spreads out from the tap until it meets a different colour.',
    create: ({ engine }) => new FillStore(engine), Panel: FillPanel,
  }),
];
