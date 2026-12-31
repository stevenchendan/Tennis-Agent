import { colors, grades, type Grade, type Target } from "./assessment";

export type Marker = { index: number; x: number; y: number; color: string };
type Point = readonly [number, number];
type Observation = { target: Target; grade?: Grade };
type Label = { left: number; top: number; box: number };
export const gradeColor = (grade?: Grade) => (grade ? colors[grades.indexOf(grade)] : undefined);

// Fan coincident landmarks out instead of hiding multiple questions behind
// the same shoulder or ankle. The circles are real keyboard-focusable buttons.
export function placeMarkers(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  checks: Observation[],
  selected: number,
  project: (t: Target) => Point,
  head: Point,
  label: Label,
) {
  const placed: Marker[] = [];
  const points = checks.map((c) => project(c.target));
  const body = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, "ball", "racket"].map((t) =>
    project(t as Target),
  );
  const clear = (x: number, y: number) => {
    if (x < 18 || x > width - 18 || y < (width <= 585 ? 20 : 74) || y > height - 63) return false;
    if (x > label.left - 20 && x < label.left + label.box + 20 && Math.abs(y - label.top) < 34) return false;
    if (placed.some((m) => Math.abs(m.x - x) < 35 && Math.abs(m.y - y) < 35)) return false;
    if (Math.hypot(x - head[0], y - head[1]) < height * 0.053 + 15) return false;
    return !body.some(([a, b]) => Math.hypot(x - a, y - b) < 32);
  };
  points.forEach(([x, y], index) => {
    if (index === selected || x < 0 || y < 0 || x > width || y > height) return;
    const side = x > width * 0.5 ? 1 : -1;
    for (let d = 45; d <= Math.min(200, width * 0.51); d += 19) {
      for (const angle of [0, -0.55, 0.55, -1, 1, Math.PI, Math.PI - 0.55, Math.PI + 0.55, -1.4, 1.4]) {
        const a = x + side * d * Math.cos(angle),
          b = y + d * Math.sin(angle);
        if (!clear(a, b)) continue;
        const t = Math.max(0, Math.min(1, ((head[0] - x) * (a - x) + (head[1] - y) * (b - y)) / (d * d)));
        if (t > 0 && Math.hypot(x + t * (a - x) - head[0], y + t * (b - y) - head[1]) < height * 0.044) continue;
        const color = gradeColor(checks[index].grade) ?? "#eef6ff";
        const gap = Math.hypot(x - points[selected][0], y - points[selected][1]) < 19 ? 15 : 5;
        ctx.beginPath();
        ctx.moveTo(x + ((a - x) * gap) / d, y + ((b - y) * gap) / d);
        ctx.lineTo(a, b);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#0b172871";
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = color;
        ctx.stroke();
        if (gap === 5) {
          ctx.beginPath();
          ctx.arc(x, y, 3.25, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = "#08101e";
          ctx.stroke();
        }
        placed.push({ index, x: a, y: b, color });
        return;
      }
    }
  });
  return placed;
}
