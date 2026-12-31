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
assert.deepEqual(parseReport(JSON.stringify({ ...report, reflections: true })), report);
report.marks = { 1.1: "良好", 3.2: "优秀", 7.2: "需关注" };
assert.deepEqual(
  summary(report).groups.map((list) => list.length),
  [1, 1, 1],
);
assert.equal(summary(report, 3).count, 0);
assert.throws(() => parseReport('{"marks":{"1.1":"bad"}}'));
assert.throws(() => parseReport(JSON.stringify({ ...report, marks: { 9.1: "优秀" } })));
report.note = "</script><script>document.body.remove()</script>";
// Earlier drafts can carry a retired style. Preserve all assessment fields.
for (const look of [0, 1, 2]) {
  assert.deepEqual(parseReport(JSON.stringify({ ...report, look })), report);
}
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
const gpu = process.argv.includes("--gpu");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: [gpu ? "--enable-gpu" : "--enable-unsafe-swiftshader", "--disable-logging"],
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
    if (m.type() === "error") errors.push(m.text());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const checkLake = async () => {
    await page.getByText("湖畔手绘", { exact: true }).waitFor({ timeout: 15000 });
    for (const name of ["湖畔手绘", "暮空动画", "夜场漫画"]) assert.equal(await button(name).count(), 0);
    assert.equal(await button("人物特写").count(), 1);
  };
  const open = async (file) => {
    await page.goto(pathToFileURL(file).href);
    await checkLake();
  };
  const download = async (element, file) => {
    const pending = page.waitForEvent("download");
    await element.click();
    await (await pending).saveAs(file);
  };
  const snap = async (name) => page.screenshot({ path: path.join(cache, name + ".png"), fullPage: true });
  await open(path.join(root, "public/serve-screen.html"));
  await snap("coach");
  await button("定位转体幅度").click();
  assert.equal(await button("转体幅度").getAttribute("aria-pressed"), "true");
  await button("当前项评为需关注").click();
  assert.equal(await button("转体幅度 · 需关注").getAttribute("aria-pressed"), "true");
  await button("击球高度 · 良好").click();
  assert.equal(await button("当前项评为良好").getAttribute("aria-pressed"), "true");
  await button("31 项总表").click();
  assert.equal(await page.locator(".allRows .entry").count(), 31);
  await button("抛球方向 · 优秀").click();
  assert.equal(await page.locator(".rating h2").innerText(), stages[1].name);
  await button("当前项评为优秀").click();
  await button("转体幅度 · 需关注").click();
  await button("击球高度 · 良好").click();
  await button("仅看本阶段").click();
  assert.equal(await page.locator(".sequenceHead b").innerText(), "0");
  const screen = page.locator(".viewport canvas").first();
  assert.equal(await page.getByLabel("发球时间").inputValue(), "1.26");
  await button("评分点").click();
  await page.locator(".pin").first().waitFor({ state: "detached" });
  assert.equal(await page.locator(".pin").count(), 0);
  assert.equal(await button("光追反射").count(), 0);
  await button("评分点").click();
  await page.locator(".pin").first().waitFor();
  if (gpu) {
    const capabilities = await screen.evaluate((canvas) => {
      const gl = canvas.getContext("webgl2");
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      return {
        renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
        version: gl.getParameter(gl.VERSION),
        samples: gl.getParameter(gl.SAMPLES),
      };
    });
    console.log(capabilities);
    assert(!/SwiftShader|llvmpipe|basic render driver/i.test(capabilities.renderer), "Software renderer");
  }
  const labelLayer = () => page.locator(".viewport canvas").last().evaluate((canvas) => canvas.toDataURL());
  const checkPortrait = async () => {
    const position = () => page.getByLabel("发球时间").inputValue();
    const before = await position();
    await page.mouse.move(0, 0);
    const labels = await labelLayer();
    const wide = await screen.screenshot();
    await button("人物特写").click();
    await button("返回动作").waitFor();
    assert.equal(await button("人物特写").getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator(".pin").count(), 0);
    const close = await screen.screenshot();
    assert(!close.equals(wide));
    const box = await screen.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 64, box.y + box.height / 2 + 12);
    await page.mouse.up();
    assert(!close.equals(await screen.screenshot()), "Portrait must orbit");
    await button("返回动作").click();
    assert.equal(await position(), before);
    assert.equal(await button("人物特写").getAttribute("aria-pressed"), "false");
    await page.mouse.move(0, 0);
    await page.locator(".pin").first().waitFor();
    assert.equal(await button("推荐").getAttribute("aria-pressed"), "true");
    assert(labels === (await labelLayer()), "Restore the projected action landmarks");
  };
  await checkPortrait();
  const frame = await screen.boundingBox();
  const clip = { x: frame.x, y: frame.y + 80, width: frame.width, height: frame.height - 160 };
  const withTrace = await page.screenshot({ clip });
  const annotation = await labelLayer();
  await button("轨迹").click();
  assert(annotation === (await labelLayer()), "Disabling 3D trails should leave 2D labels unchanged");
  assert(
    !withTrace.equals(await page.screenshot({ clip })),
    "GPU-rendered trails should change the action frame",
  );
  await button("轨迹").click();
  await page.keyboard.press("c");
  assert.equal(await button("近景").getAttribute("aria-pressed"), "true");
  await snap("contact-close");
  await page.locator(".viewport").dblclick();
  assert.equal(await button("近景").getAttribute("aria-pressed"), "false");
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await page.keyboard.press("f");
    await page.waitForFunction(() => document.fullscreenElement?.classList.contains("player"));
    await page.waitForFunction(() => document.querySelector(".viewport canvas").height > 500);
    await page.screenshot({ path: path.join(cache, "fullscreen.png") });
    await button("退出全屏").click();
    await page.waitForFunction(() => !document.fullscreenElement);
  }
  for (const width of [390, 320, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width === 390) await snap("mobile");
    if (width === 320) {
      await checkPortrait();
      for (const i of [4, 5]) {
        await page.locator(".tile").nth(i).click();
        const top = await page.locator("canvas").first().boundingBox();
        const controls = await page.locator(".switch").boundingBox();
        assert(controls.y + controls.height <= top.y);
        await snap("narrow-" + (i + 1));
      }
      await page.locator(".tile").nth(2).click();
      await snap("narrow");
      await button("近景").click();
      await snap("narrow-close");
      await button("近景").click();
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
  await button("人物特写").click();
  await marks.click();
  assert.equal(await button("人物特写").getAttribute("aria-pressed"), "false");
  await marks.click();
  assert.equal(await marks.getAttribute("aria-pressed"), "false");
  await marks.click();
  await page.getByLabel("学员姓名").fill("测试学员");
  await page.keyboard.press("c");
  assert.equal(await button("近景").getAttribute("aria-pressed"), "false");
  await page.keyboard.press("Backspace");
  await page.getByLabel("教练留言").fill(report.note);
  await page.evaluate(() => {
    const key = "tennis-agent.serve-screen.v1";
    const draft = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...draft, look: 1 }));
  });
  await page.reload();
  await checkLake();
  assert.equal(await page.getByLabel("教练留言").inputValue(), report.note);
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
  await checkPortrait();
  assert.equal(await button("光追反射").count(), 0);
  assert(!Object.hasOwn(JSON.parse(await page.locator("#serve-data").textContent()), "look"));
  assert.equal(await page.locator(".direct [role=group]").count(), 0);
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
