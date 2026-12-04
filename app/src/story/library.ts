// Loads series, chapters and characters from the downloaded assets, falling back to the bundled copy.
import { readText } from '../assets/localAssets';
import { parseScript } from './parser';
import { CharacterDef, ChapterDef, Library, Script, SeriesDef } from './types';

export function loadLibrary(): Library {
  const seriesSrc = readText('story/series.json');
  const charSrc = readText('story/characters.json');
  const series: SeriesDef[] = seriesSrc ? JSON.parse(seriesSrc).series ?? [] : [];
  const rawChars: Record<string, Omit<CharacterDef, 'id'>> = charSrc ? JSON.parse(charSrc).characters ?? {} : {};
  const characters: Record<string, CharacterDef> = {};
  for (const [id, c] of Object.entries(rawChars)) characters[id.toLowerCase()] = { ...c, id: id.toLowerCase() };
  return { series, characters };
}

const scriptCache = new Map<string, { src: string; script: Script }>();

export function loadScript(chapter: ChapterDef): Script {
  const src = readText(chapter.file);
  if (src == null) throw new Error(`Story file "${chapter.file}" is not downloaded yet. Connect to the internet once and try again.`);
  const cached = scriptCache.get(chapter.id);
  if (cached && cached.src === src) return cached.script;
  const script = parseScript(src, chapter.id, chapter.file);
  scriptCache.set(chapter.id, { src, script });
  return script;
}

export function findChapter(lib: Library, chapterId: string): { series: SeriesDef; chapter: ChapterDef; index: number } | null {
  for (const series of lib.series) {
    const index = series.chapters.findIndex((c) => c.id === chapterId);
    if (index >= 0) return { series, chapter: series.chapters[index], index };
  }
  return null;
}

export function isUnlocked(chapter: ChapterDef, completed: string[]): boolean {
  return (chapter.requires ?? []).every((r) => completed.includes(r));
}
