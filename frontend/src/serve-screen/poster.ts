import { stages, grades, summary, type Report } from "./assessment";

// Native canvas avoids remote fonts, cross-origin screenshots and page chrome.
// Measure the same layout before painting, including long student notes.
export async function poster(report: Report, thumbnails: string[]): Promise<Blob> {
  const poses = await Promise.all(
    thumbnails.map(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    }),
  );
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const navy = "#102039",
    gray = "#51647b",
    lime = "#c5f76b";
  const all = summary(report);
  const ink = ["#bd452d", "#1276a2", "#237347"];
  const layout = (draw: boolean) => {
    function rect(x: number, y: number, w: number, h: number, color: string, r = 0) {
      if (!draw) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
    }
    function text(value: string, x: number, y: number, size: number, color = navy, weight = 500, max = 490) {
      ctx.font = weight + " " + size + "px 'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif";
      ctx.fillStyle = color;
      let row = "";
      for (const char of value) {
        if (char === "\n" || ctx.measureText(row + char).width > max) {
          if (draw) ctx.fillText(row, x, y);
          row = "";
          y += size * 1.55;
        }
        if (char !== "\n") row += char;
      }
      if (draw) ctx.fillText(row, x, y);
      return y + size * 1.55;
    }
    rect(0, 0, 540, canvas.height / 2, "#f0f4f8");
    rect(0, 0, 540, 155, navy);
    if (draw) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 540, 155);
      ctx.clip();
      ctx.translate(465, 67);
      ctx.rotate(-0.52);
      ctx.strokeStyle = "#294261";
      ctx.lineWidth = 2;
      ctx.strokeRect(-58, -130, 116, 260);
      ctx.strokeRect(-45, -130, 90, 260);
      ctx.strokeRect(-45, -67, 90, 134);
      ctx.strokeRect(-58, -1, 116, 2);
      ctx.strokeRect(-1, -67, 2, 134);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(457, 60, 17, 0, Math.PI * 2);
      ctx.fillStyle = lime;
      ctx.fill();
      ctx.strokeStyle = navy;
      ctx.beginPath();
      ctx.arc(438, 48, 16, -0.28, 1.37);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(476, 72, 16, 2.85, 4.5);
      ctx.stroke();
    }
    text("TENNIS AGENT     /     SERVE", 24, 32, 13, lime, 800);
    text(all.count ? "发球评估报告" : "发球八阶段", 23, 80, 34, "white", 750);
    const info = [report.name.trim(), report.left ? "左手持拍" : "右手持拍", all.count ? report.date : ""].filter(
      Boolean,
    );
    text(info.join("   ·   "), 25, 113, 14, "#d9e8fb", 500, 475);
    let y = 155;
    if (all.count) {
      rect(0, y, 540, 56, "white");
      [...grades, "未评"].forEach((g, i) => {
        text(
          g + "  " + (all.groups[i]?.length ?? all.total - all.count),
          24 + 126 * i,
          y + 34,
          16,
          ink[i] ?? gray,
          700,
        );
      });
      y += 56;
    }
    if (report.note.trim()) {
      const start = y + 14;
      const end = text(report.note.trim(), 36, y + 77, 16, navy, 500, 463);
      rect(16, start, 508, end - start, "#e1f1d6", 14);
      text("教练留言", 36, y + 46, 17, "#275e3c", 700);
      y = text(report.note.trim(), 36, y + 77, 16, navy, 500, 463);
    }
    stages.forEach((stage, s) => {
      const summaryHere = summary(report, s);
      const y0 = y + 14;
      // Reserve one line per rating group, allowing the labels to wrap.
      const rows = summaryHere.groups
        .map((group, i) => ({ value: group.map((it) => it.label).join("、"), i }))
        .filter((g) => g.value);
      const cue = summaryHere.groups[0][0]?.cue ?? stage.drill;
      function detail() {
        let cursor = text(cue, 151, y0 + 72, 16, gray, 500, 352);
        if (rows.length) cursor += 5;
        for (const row of rows) {
          text(grades[row.i], 151, cursor, 14, ink[row.i], 750);
          cursor = text(row.value, 207, cursor, 14, navy, 500, 296);
        }
        return Math.max(y0 + 139, cursor);
      }
      const height = detail() - y0;
      rect(16, y0, 508, height, "white", 14);
      rect(26, y0 + 10, 109, height - 20, "#203655", 10);
      if (draw) {
        ctx.save();
        ctx.translate(80, y0 + height / 2);
        ctx.scale(report.left ? -1 : 1, 1);
        ctx.drawImage(poses[s], -49, -56, 98, 112);
        ctx.restore();
      }
      text("0" + (s + 1), 151, y0 + 39, 18, "#16806a", 800);
      text(stage.name, 185, y0 + 40, 22, navy, 750);
      text(stage.phase, 287, y0 + 38, 13, gray);
      if (all.count) text(summaryHere.count + " / " + summaryHere.total + " 项", 448, y0 + 38, 13, gray, 600);
      y = detail();
    });
    y = text("参考 Kovacs Institute 发球清单 · 动作仅作示意", 23, y + 36, 13, gray, 600);
    y = text("Tennis-MoCap / Pulgarin-Giraldo et al. · 改编 CC BY-SA 3.0", 23, y, 11, gray);
    y = text("球拍数据 Durlind et al. · University of Bath (2025) · CC BY 4.0", 23, y, 11, gray);
    return Math.ceil(y + 6);
  };
  canvas.width = 1080;
  canvas.height = layout(false) * 2;
  ctx.scale(2, 2);
  layout(true);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed"))), "image/png"),
  );
}
