import { Position } from '../story/types';

export const C = {
  bg: '#120f1d',
  panel: '#1d1830',
  panelBorder: '#3a3156',
  accent: '#8a6fb3',
  accentSoft: '#8a6fb355',
  text: '#f2eefb',
  muted: '#a69cbf',
  danger: '#d46a8a',
  good: '#7fc9a6',
};

export const POS_X: Record<Position, number> = {
  farleft: 0.12,
  left: 0.28,
  center: 0.5,
  right: 0.72,
  farright: 0.88,
};

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function formatDate(ms: number) {
  const d = new Date(ms);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
