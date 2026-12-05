// Plays every chapter through every choice path to catch script errors.
// Run: npx tsx scripts/test-story.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseScript } from '../src/story/parser';
import { start, advance, choose } from '../src/engine/engine';
import type { GameState, Script } from '../src/story/types';

const root = join(__dirname, '..', '..', 'content');
const series = JSON.parse(readFileSync(join(root, 'story/series.json'), 'utf8')).series;
const chars = JSON.parse(readFileSync(join(root, 'story/characters.json'), 'utf8')).characters;
for (const [id, c] of Object.entries<any>(chars)) c.id = id;

let failures = 0;
function play(script: Script, flags: Record<string, string>, picks: number[]): { endings: string[]; flags: Record<string,string>[] } {
  const out = { endings: [] as string[], flags: [] as Record<string,string>[] };
  const walk = (st: GameState, depth: number) => {
    let s = st;
    for (let i = 0; i < 5000; i++) {
      if (s.finished) { out.endings.push(s.finished.endingTitle ?? '(end)'); out.flags.push(s.flags); return; }
      if (s.choice) { s.choice.forEach((_, k) => walk(choose(s, script, chars, k).state, depth + 1)); return; }
      for (const who of Object.keys(s.chars)) if (!chars[who]) { console.error(`  unknown character "${who}" in ${script.chapterId}`); failures++; }
      s = advance(s, script, chars).state;
    }
    throw new Error('too many steps');
  };
  walk(start('x', script, chars, flags).state, 0);
  return out;
}

let carried: Record<string,string>[] = [{}];
for (const se of series) for (const ch of se.chapters) {
  if (!ch.file) { console.log(`${ch.id}: image chapter (${ch.panels}) — skipped`); continue; }
  const script = parseScript(readFileSync(join(root, ch.file), 'utf8'), ch.id, ch.file);
  const next: Record<string,string>[] = [];
  const endings = new Set<string>();
  for (const f of carried) { const r = play(script, f, []); r.endings.forEach((e) => endings.add(e)); next.push(...r.flags); }
  console.log(`${ch.id}: ${script.cmds.length} commands, paths=${next.length}, endings=${[...endings].join(' | ')}`);
  carried = next;
}
if (failures) { console.error(`${failures} problems`); process.exit(1); }
console.log('OK');
