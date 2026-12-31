import type { Report } from "./assessment";

// Only the whitelisted report and the static bundle travel to the student.
// Never serialize DOM inputs, browser extensions or the coach's local storage.
export function serveDocument(css: string, script: string, report: Report | null) {
  const title = report ? "发球八阶段 · 学员版" : "3D 发球评估 · 教练版";
  const payload = JSON.stringify(report).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>${title} | Tennis Agent</title>
<style id="serve-css">${css}</style></head>
<body><div id="root"></div><noscript>请用支持 JavaScript 的浏览器打开此文件。</noscript>
<script type="application/json" id="serve-data">${payload}</script>
<script id="serve-app">${script.replace(/<\/script/gi, "<\\/script")}</script>
</body></html>`;
}
