import type { cycleSegments } from './analysis';

export type Segments = NonNullable<ReturnType<typeof cycleSegments>>;

export const phaseNames = ['Règles', 'Folliculaire', 'Ovulation', 'Lutéale'] as const;
export const phaseColors = ['#DB2459', '#FFBB7C', '#54CEBC', '#B196EB'];

export const phaseTints = phaseColors.map(color => color + '24');

export function polar(turn: number, radius: number) {
  const angle = 2 * Math.PI * turn;
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

// Blend only around a boundary. Even the shortest phase keeps its own colour at its centre.
export function bandColor(segments: Segments, turn: number) {
  const index = segments.findIndex((_, i) => i === segments.length - 1 || turn < segments[i + 1].offset);
  const segment = segments[index];
  const distance = turn - segment.offset;
  const firstHalf = distance < segment.fraction / 2;
  const neighbor = (index + (firstHalf ? 3 : 1)) % 4;
  const blend = Math.min(0.055, segment.fraction / 2, segments[neighbor].fraction / 2);
  const edge = firstHalf ? distance : segment.fraction - distance;
  if (edge >= blend) return phaseColors[index];
  const weight = (1 - edge / blend) / 2;
  const channels = [1, 3, 5].map(i => {
    const a = parseInt(phaseColors[index].slice(i, i + 2), 16);
    const b = parseInt(phaseColors[neighbor].slice(i, i + 2), 16);
    return Math.round(a + (b - a) * weight);
  });
  return '#' + channels.map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase();
}

// Only the labels may move. The white ticks stay on the true boundaries.
export function datePositions(segments: Segments, size: number, width: number) {
  const placed: { x: number; y: number }[] = [];
  for (const segment of segments) {
    for (let i = 0; i < 200; i++) {
      const shift = Math.ceil(i / 2) * (i % 2 ? 1 : -1) / 200;
      const point = polar(segment.offset + shift, size / 2 + 17);
      const limit = width / 2 - 27;
      point.x = Math.min(limit, Math.max(-limit, point.x));
      if (placed.every(p => Math.abs(p.x - point.x) >= 55 || Math.abs(p.y - point.y) >= 23)) {
        placed.push(point);
        break;
      }
    }
  }
  return placed;
}
