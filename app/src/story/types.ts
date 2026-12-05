// Shared types for story content and the engine.

export type Position = 'farleft' | 'left' | 'center' | 'right' | 'farright';
export const POSITIONS: Position[] = ['farleft', 'left', 'center', 'right', 'farright'];

export type ImagePos = 'center' | 'left' | 'right' | 'top' | 'full';
export const IMAGE_POSITIONS: ImagePos[] = ['center', 'left', 'right', 'top', 'full'];

export type TextSize = 'small' | 'normal' | 'big';

export type Cmd =
  | { t: 'say'; line: number; speaker?: string; expr?: string; text: string; size: TextSize }
  | { t: 'bg'; line: number; key: string | null }
  | { t: 'panel'; line: number; key: string | null }
  | { t: 'image'; line: number; key: string | null; pos: ImagePos }
  | { t: 'bgm'; line: number; key: string | null }
  | { t: 'se'; line: number; key: string }
  | { t: 'show'; line: number; char: string; pos: Position; expr?: string }
  | { t: 'expr'; line: number; char: string; expr: string }
  | { t: 'move'; line: number; char: string; pos: Position }
  | { t: 'hide'; line: number; char: string | '*' }
  | { t: 'label'; line: number; name: string }
  | { t: 'jump'; line: number; label: string }
  | { t: 'choice'; line: number; options: { text: string; label: string; flag?: { key: string; value: string } }[] }
  | { t: 'set'; line: number; key: string; value: string }
  | { t: 'if'; line: number; key: string; op: '==' | '!='; value: string; label: string }
  | { t: 'ending'; line: number; id: string; title: string }
  | { t: 'wait'; line: number; ms: number }
  | { t: 'end'; line: number };

export interface Script {
  chapterId: string;
  cmds: Cmd[];
  labels: Record<string, number>;
}

export interface Live2DExpression {
  /** Motion to play: "Group" , "Group:index" or part of a motion file name. */
  motion?: string;
  /** Expression name from the model's .model3.json */
  expression?: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  color?: string;
  /** expression name -> image path (relative to the asset root) */
  sprites?: Record<string, string>;
  live2d?: {
    model: string; // path to .model3.json
    scale?: number;
    offsetY?: number;
    expressions?: Record<string, Live2DExpression>;
  };
}

export interface ChapterDef {
  id: string;
  title: string;
  /** path of a .vn script */
  file?: string;
  /** OR a folder of PNG/JPG panels shown in name order, e.g. "panels/ch1/" */
  panels?: string;
  /** chapter ids that must be completed first */
  requires?: string[];
  summary?: string;
}

export interface SeriesDef {
  id: string;
  title: string;
  subtitle?: string;
  cover?: string;
  color?: string;
  chapters: ChapterDef[];
}

export interface Library {
  series: SeriesDef[];
  characters: Record<string, CharacterDef>;
}

export interface ShownChar {
  pos: Position;
  expr: string;
}

export interface BacklogEntry {
  speaker?: string;
  text: string;
}

export interface GameState {
  seriesId: string;
  chapterId: string;
  pc: number;
  bg: string | null;
  /** full-screen story image (a finished scene, e.g. made in SEKAI-Stories) */
  panel: string | null;
  /** picture shown inside the scene while dialogue continues */
  image?: { key: string; pos: ImagePos } | null;
  bgm: string | null;
  chars: Record<string, ShownChar>;
  speaker?: string;
  text: string;
  size: TextSize;
  choice: { text: string; label: string; flag?: { key: string; value: string } }[] | null;
  flags: Record<string, string>;
  backlog: BacklogEntry[];
  /** set once the chapter has finished */
  finished: null | { endingId?: string; endingTitle?: string };
}
