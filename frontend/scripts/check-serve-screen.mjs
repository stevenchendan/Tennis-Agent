import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { load, require, root } from "./load-tennis-source.mjs";

const dir = path.join(root, "src/serve-screen");
const { blank, stages, items, summary, parseReport, stageAt } = load(path.join(dir, "assessment"));
const { serveDocument } = load(path.join(dir, "document"));
const { ballAt, sample, contact, duration } = load(path.join(dir, "scene"));
assert.deepEqual(
  stages.map((stage) => stage.checks.length),
  [2, 5, 9, 3, 2, 5, 2, 3],
);
assert.equal(new Set(items.map((it) => it.id)).size, 31);
stages.forEach(({ time }, i) => assert.equal(stageAt(time), i));
const report = blank();
report.marks = { 1.1: "良好", 3.2: "优秀", 7.2: "需关注" };
assert.deepEqual(
  summary(report).groups.map((list) => list.length),
  [1, 1, 1],
);
assert.equal(summary(report, 3).count, 0);
assert.throws(() => parseReport('{"marks":{"1.1":"bad"}}'));
assert.throws(() => parseReport(JSON.stringify({ ...report, marks: { 9.1: "优秀" } })));
report.note = "</script><script>document.body.remove()</script>";
const doc = serveDocument("", "", report);
assert(!doc.includes(report.note));
assert.deepEqual(parseReport(doc.match(/id="serve-data">(.+?)<\/script>/)[1]), report);
assert(ballAt(contact).distanceTo(sample(contact).racket) < 1e-6);
for (let t = 0; t <= duration; t += 0.01) {
  const p = sample(t);
  assert([ballAt(t), p.racket, p.tip, ...p.joints].every((v) => Number.isFinite(v.length())));
}
console.log("Verified 31 items, rating groups, safe serialization, poses and contact.");
if (!process.argv.includes("--browser")) process.exit(0);

// Optional browser checks use an externally supplied Playwright installation.
const { chromium } = require("playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader", "--disable-logging"],
});
const output = path.join(root, "../output/serve");
const cache = path.join(root, "../tmp/serve-tests");
fs.mkdirSync(cache, { recursive: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, offline: true });
  page.on("pageerror", (e) => {
    errors.push(String(e));
    console.error(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const open = async (file) => {
    await page.goto(pathToFileURL(file).href);
    await page.getByText("动作示范", { exact: true }).waitFor({ timeout: 15000 });
  };
  const download = async (element, file) => {
    const pending = page.waitForEvent("download");
    await element.click();
    await (await pending).saveAs(file);
  };
  const snap = async (name) => page.screenshot({ path: path.join(cache, name + ".png"), fullPage: true });
  await open(path.join(root, "public/serve-screen.html"));
  await snap("coach");
  for (const width of [390, 320, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width === 390) await snap("mobile");
    if (width === 320) {
      for (const i of [4, 5]) {
        await page.locator(".tile").nth(i).click();
        const top = await page.locator("canvas").first().boundingBox();
        const controls = await page.locator(".switch").boundingBox();
        assert(controls.y + controls.height <= top.y);
        await snap("narrow-" + (i + 1));
      }
      await page.locator(".tile").nth(2).click();
      await snap("narrow");
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  for (let i = 0; i < 8; i++) {
    await page.locator(".tile").nth(i).click();
    assert.equal(await page.locator(".entry").count(), stages[i].checks.length);
    assert.equal(await page.locator(".rating h2").innerText(), stages[i].name);
    if (i === 2) await snap("loading");
  }
  await button("背面").click();
  await button("播放完整发球").click();
  await button("暂停").click();
  await button("下一帧").click();
  await page.getByLabel("持拍手").selectOption("left");
  await button("推荐").click();
  await page.locator(".tile").nth(5).click();
  await snap("left");
  await page.setViewportSize({ width: 430, height: 900 });
  await page.locator(".tile").nth(4).click();
  await snap("left-5");
  await page.setViewportSize({ width: 1280, height: 900 });
  const marks = button("双脚站位 · 需关注");
  await page.locator(".tile").first().click();
  await marks.click();
  await marks.click();
  assert.equal(await marks.getAttribute("aria-pressed"), "false");
  await marks.click();
  await page.getByLabel("学员姓名").fill("测试学员");
  await page.getByLabel("教练留言").fill(report.note);
  await page.reload();
  await page.getByText("动作示范", { exact: true }).waitFor();
  assert.equal(await marks.getAttribute("aria-pressed"), "true");
  await button("发给学生").click();
  await download(button("下载学员版 HTML"), path.join(cache, "student.html"));
  await download(page.getByText("保存长图", { exact: true }), path.join(cache, "report.png"));
  await button("关闭").click();
  await button("新评估").click();
  await button("清空并开始").click();
  assert.equal(await page.getByLabel("学员姓名").inputValue(), "");
  for (let i = 0; i < stages.length; i++) {
    await page.locator(".tile").nth(i).click();
    for (const check of stages[i].checks) await button(check.label + " · 良好").click();
  }
  assert.equal(await page.locator(".sequenceHead b").innerText(), "31");
  await button("查看报告").click();
  await page.locator(".poster").waitFor();
  await open(path.join(cache, "student.html"));
  assert.equal(await page.locator(".note").innerText(), report.note);
  assert.equal(await page.locator(".grade,textarea").count(), 0);
  assert.equal(await page.getByLabel("持拍手").inputValue(), "left");
  await open(path.join(output, "3D发球八阶段-学员版.html"));
  assert.equal(await page.locator(".note").count(), 0);
  await snap("guide");
  await button("保存图解").click();
  await download(page.getByText("保存长图", { exact: true }), path.join(output, "发球八阶段-练习图解.png"));
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : get.call(this, type, ...args);
    };
  });
  await page.reload();
  await page.getByText("骨架示意", { exact: true }).waitFor();
  await button("侧面").click();
  await snap("fallback");
  assert.deepEqual(errors, []);
  console.log("Verified offline coach, student, PNG, draft, playback and responsive layouts.");
} finally {
  await browser.close();
}
