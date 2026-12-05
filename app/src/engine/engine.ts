// The VN engine: a pure state machine. It has no React or native code, so it can be tested in Node.
import { BacklogEntry, CharacterDef, GameState, Script } from '../story/types';

export interface StepResult {
  state: GameState;
  /** sound effects to play this step */
  se: string[];
  /** if set, the engine paused on @wait; call advance() after this many ms */
  waitMs: number | null;
  /** key of the line now shown, used for "read" tracking and skip */
  lineKey: string | null;
}

const BACKLOG_MAX = 300;
const MAX_STEPS = 20000;

export function findCharacter(
  characters: Record<string, CharacterDef>,
  speaker: string | undefined,
): CharacterDef | undefined {
  if (!speaker) return undefined;
  const s = speaker.toLowerCase();
  if (characters[s]) return characters[s];
  return Object.values(characters).find((c) => c.name.toLowerCase() === s);
}

export function lineKey(state: GameState): string {
  return `${state.chapterId}:${state.pc}`;
}

export function initialState(seriesId: string, chapterId: string, flags: Record<string, string> = {}): GameState {
  return {
    seriesId,
    chapterId,
    pc: -1,
    bg: null,
    panel: null,
    image: null,
    bgm: null,
    chars: {},
    speaker: undefined,
    text: '',
    size: 'normal',
    choice: null,
    flags: { ...flags },
    backlog: [],
    finished: null,
  };
}

function pushLog(log: BacklogEntry[], e: BacklogEntry): BacklogEntry[] {
  const next = log.length >= BACKLOG_MAX ? log.slice(log.length - BACKLOG_MAX + 1) : log.slice();
  next.push(e);
  return next;
}

/** Run commands starting at `start` until something needs the player. */
function run(
  prev: GameState,
  script: Script,
  characters: Record<string, CharacterDef>,
  start: number,
): StepResult {
  const s: GameState = { ...prev, chars: { ...prev.chars }, flags: { ...prev.flags }, choice: null };
  const se: string[] = [];
  let pc = start;

  for (let guard = 0; guard < MAX_STEPS; guard++) {
    const c = script.cmds[pc];
    if (!c) {
      s.pc = pc;
      s.finished = s.finished ?? {};
      return { state: s, se, waitMs: null, lineKey: null };
    }
    switch (c.t) {
      case 'say': {
        const ch = findCharacter(characters, c.speaker);
        if (ch && c.expr && s.chars[ch.id]) s.chars[ch.id] = { ...s.chars[ch.id], expr: c.expr };
        s.pc = pc;
        s.speaker = c.speaker ? ch?.name ?? c.speaker : undefined;
        s.text = c.text;
        s.size = c.size;
        s.backlog = pushLog(s.backlog,{ speaker: s.speaker, text: c.text });
        return { state: s, se, waitMs: null, lineKey: `${s.chapterId}:${pc}` };
      }
      case 'choice':
        s.pc = pc;
        s.choice = c.options;
        return { state: s, se, waitMs: null, lineKey: null };
      case 'wait':
        s.pc = pc;
        s.text = '';
        s.speaker = undefined;
        return { state: s, se, waitMs: c.ms, lineKey: null };
      case 'bg':
        s.bg = c.key;
        s.panel = null;
        break;
      case 'image':
        s.image = c.key ? { key: c.key, pos: c.pos } : null;
        break;
      case 'panel':
        s.panel = c.key;
        if (!c.key) break;
        // A panel is a whole scene: show it and wait for a tap.
        s.pc = pc;
        s.text = '';
        s.speaker = undefined;
        s.backlog = pushLog(s.backlog, { text: '🖼' });
        return { state: s, se, waitMs: null, lineKey: `${s.chapterId}:${pc}` };
      case 'bgm':
        s.bgm = c.key;
        break;
      case 'se':
        se.push(c.key);
        break;
      case 'show': {
        const old = s.chars[c.char];
        s.chars[c.char] = { pos: c.pos, expr: c.expr ?? old?.expr ?? 'normal' };
        break;
      }
      case 'expr':
        if (s.chars[c.char]) s.chars[c.char] = { ...s.chars[c.char], expr: c.expr };
        break;
      case 'move':
        if (s.chars[c.char]) s.chars[c.char] = { ...s.chars[c.char], pos: c.pos };
        break;
      case 'hide':
        if (c.char === '*') s.chars = {};
        else delete s.chars[c.char];
        break;
      case 'label':
        break;
      case 'jump':
        pc = script.labels[c.label];
        continue;
      case 'set':
        s.flags[c.key] = c.value;
        break;
      case 'if': {
        const v = s.flags[c.key] ?? '';
        if ((c.op === '==') === (v === c.value)) {
          pc = script.labels[c.label];
          continue;
        }
        break;
      }
      case 'ending':
        s.pc = pc;
        s.finished = { endingId: c.id, endingTitle: c.title };
        return { state: s, se, waitMs: null, lineKey: null };
      case 'end':
        s.pc = pc;
        s.finished = s.finished ?? {};
        return { state: s, se, waitMs: null, lineKey: null };
    }
    pc++;
  }
  throw new Error(`Script ${script.chapterId} looped forever (check your @jump / @if commands)`);
}

export function start(
  seriesId: string,
  script: Script,
  characters: Record<string, CharacterDef>,
  flags: Record<string, string> = {},
): StepResult {
  return run(initialState(seriesId, script.chapterId, flags), script, characters, 0);
}

export function advance(state: GameState, script: Script, characters: Record<string, CharacterDef>): StepResult {
  if (state.choice || state.finished) return { state, se: [], waitMs: null, lineKey: null };
  return run(state, script, characters, state.pc + 1);
}

export function choose(
  state: GameState,
  script: Script,
  characters: Record<string, CharacterDef>,
  index: number,
): StepResult {
  const opt = state.choice?.[index];
  if (!opt) return { state, se: [], waitMs: null, lineKey: null };
  const flagged: GameState = {
    ...state,
    choice: null,
    flags: opt.flag ? { ...state.flags, [opt.flag.key]: opt.flag.value } : state.flags,
    backlog: pushLog(state.backlog, { text: `▶ ${opt.text}` }),
  };
  return run(flagged, script, characters, script.labels[opt.label]);
}
