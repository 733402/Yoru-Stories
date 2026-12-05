// Parser for the .vn story script format. See docs/SCRIPT.md for the full reference.
import { Cmd, IMAGE_POSITIONS, ImagePos, Position, POSITIONS, Script, TextSize } from './types';

export class ScriptError extends Error {
  constructor(public file: string, public line: number, msg: string) {
    super(`${file}:${line}: ${msg}`);
  }
}

const POS_ALIASES: Record<string, Position> = {
  l: 'left', c: 'center', r: 'right', ll: 'farleft', rr: 'farright',
  middle: 'center', mid: 'center', 'far-left': 'farleft', 'far-right': 'farright',
};

function parsePos(s: string | undefined, file: string, line: number): Position {
  const v = (s ?? 'center').toLowerCase();
  if ((POSITIONS as string[]).includes(v)) return v as Position;
  if (POS_ALIASES[v]) return POS_ALIASES[v];
  throw new ScriptError(file, line, `unknown position "${s}" (use ${POSITIONS.join(', ')})`);
}

function parseSize(text: string): { text: string; size: TextSize } {
  const m = text.match(/^(.*?)\s*\{(big|small|normal)\}\s*$/);
  if (m) return { text: m[1], size: m[2] as TextSize };
  return { text, size: 'normal' };
}

export function parseScript(src: string, chapterId: string, file = chapterId): Script {
  const cmds: Cmd[] = [];
  const labels: Record<string, number> = {};
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let pendingChoice: Extract<Cmd, { t: 'choice' }> | null = null;

  for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    const raw = lines[i];
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    // Options belonging to a @choice block: "- Text -> label [flag=value]"
    if (line.startsWith('- ')) {
      if (!pendingChoice) throw new ScriptError(file, n, 'choice option outside of @choice');
      const m = line.slice(2).match(/^(.*?)\s*->\s*([\w-]+)(?:\s*\[\s*([\w-]+)\s*=\s*([^\]]+?)\s*\])?$/);
      if (!m) throw new ScriptError(file, n, 'choice option must look like "- Text -> label"');
      pendingChoice.options.push({
        text: m[1],
        label: m[2],
        flag: m[3] ? { key: m[3], value: m[4] } : undefined,
      });
      continue;
    }
    if (pendingChoice) {
      if (pendingChoice.options.length === 0) throw new ScriptError(file, pendingChoice.line, '@choice has no options');
      pendingChoice = null;
    }

    if (line.startsWith('@')) {
      const [head, ...rest] = line.slice(1).split(/\s+/);
      const arg = line.slice(1 + head.length).trim();
      switch (head.toLowerCase()) {
        case 'panel':
          cmds.push({ t: 'panel', line: n, key: arg && arg !== 'none' ? arg : null });
          break;
        case 'image': {
          if (!arg || arg === 'none') {
            cmds.push({ t: 'image', line: n, key: null, pos: 'center' });
            break;
          }
          // "@image path [position]" — the last word is a position if it is one, so paths may contain spaces.
          const last = rest[rest.length - 1]?.toLowerCase();
          const hasPos = rest.length > 1 && (IMAGE_POSITIONS as string[]).includes(last);
          const key = hasPos ? arg.slice(0, arg.lastIndexOf(rest[rest.length - 1])).trim() : arg;
          cmds.push({ t: 'image', line: n, key, pos: (hasPos ? last : 'center') as ImagePos });
          break;
        }
        case 'bg':
          cmds.push({ t: 'bg', line: n, key: arg && arg !== 'none' ? arg : null });
          break;
        case 'bgm':
          cmds.push({ t: 'bgm', line: n, key: arg && arg !== 'stop' ? arg : null });
          break;
        case 'se':
          if (!arg) throw new ScriptError(file, n, '@se needs a sound name');
          cmds.push({ t: 'se', line: n, key: arg });
          break;
        case 'show':
          if (!rest[0]) throw new ScriptError(file, n, '@show needs a character id');
          cmds.push({ t: 'show', line: n, char: rest[0].toLowerCase(), pos: parsePos(rest[1], file, n), expr: rest[2] });
          break;
        case 'expr':
          if (rest.length < 2) throw new ScriptError(file, n, '@expr needs a character and an expression');
          cmds.push({ t: 'expr', line: n, char: rest[0].toLowerCase(), expr: rest[1] });
          break;
        case 'move':
          if (rest.length < 2) throw new ScriptError(file, n, '@move needs a character and a position');
          cmds.push({ t: 'move', line: n, char: rest[0].toLowerCase(), pos: parsePos(rest[1], file, n) });
          break;
        case 'hide':
          cmds.push({ t: 'hide', line: n, char: !rest[0] || rest[0] === 'all' ? '*' : rest[0].toLowerCase() });
          break;
        case 'label':
          if (!rest[0]) throw new ScriptError(file, n, '@label needs a name');
          if (labels[rest[0]] !== undefined) throw new ScriptError(file, n, `label "${rest[0]}" defined twice`);
          labels[rest[0]] = cmds.length;
          cmds.push({ t: 'label', line: n, name: rest[0] });
          break;
        case 'jump':
          if (!rest[0]) throw new ScriptError(file, n, '@jump needs a label');
          cmds.push({ t: 'jump', line: n, label: rest[0] });
          break;
        case 'choice':
          pendingChoice = { t: 'choice', line: n, options: [] };
          cmds.push(pendingChoice);
          break;
        case 'set': {
          const m = arg.match(/^([\w-]+)\s*=\s*(.+)$/);
          if (!m) throw new ScriptError(file, n, '@set must look like "@set name=value"');
          cmds.push({ t: 'set', line: n, key: m[1], value: m[2].trim() });
          break;
        }
        case 'if': {
          const m = arg.match(/^([\w-]+)\s*(==|!=)\s*(.+?)\s*->\s*([\w-]+)$/);
          if (!m) throw new ScriptError(file, n, '@if must look like "@if name==value -> label"');
          cmds.push({ t: 'if', line: n, key: m[1], op: m[2] as '==' | '!=', value: m[3], label: m[4] });
          break;
        }
        case 'ending': {
          if (!rest[0]) throw new ScriptError(file, n, '@ending needs an id');
          cmds.push({ t: 'ending', line: n, id: rest[0], title: rest.slice(1).join(' ') || rest[0] });
          break;
        }
        case 'wait':
          cmds.push({ t: 'wait', line: n, ms: Math.max(0, parseInt(rest[0] ?? '500', 10) || 0) });
          break;
        case 'end':
          cmds.push({ t: 'end', line: n });
          break;
        default:
          throw new ScriptError(file, n, `unknown command "@${head}"`);
      }
      continue;
    }

    // Narration: "> text"
    if (line.startsWith('>')) {
      const { text, size } = parseSize(line.slice(1).trim());
      cmds.push({ t: 'say', line: n, text, size });
      continue;
    }

    // Dialogue: "Speaker: text" or "Speaker [expr]: text"
    const m = line.match(/^([^:\[\]]{1,40}?)\s*(?:\[\s*([\w-]+)\s*\])?\s*:\s*(.*)$/);
    if (m) {
      const { text, size } = parseSize(m[3]);
      cmds.push({ t: 'say', line: n, speaker: m[1].trim(), expr: m[2], text, size });
      continue;
    }

    // Anything else is narration too.
    const { text, size } = parseSize(line);
    cmds.push({ t: 'say', line: n, text, size });
  }
  if (pendingChoice && pendingChoice.options.length === 0) {
    throw new ScriptError(file, pendingChoice.line, '@choice has no options');
  }

  // Validate jump targets.
  for (const c of cmds) {
    const targets =
      c.t === 'jump' ? [c.label] : c.t === 'if' ? [c.label] : c.t === 'choice' ? c.options.map((o) => o.label) : [];
    for (const l of targets) {
      if (labels[l] === undefined) throw new ScriptError(file, c.line, `unknown label "${l}"`);
    }
  }
  return { chapterId, cmds, labels };
}
