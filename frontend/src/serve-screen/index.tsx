import { createRoot } from "react-dom/client";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  blank,
  colors,
  defaultItem,
  grades,
  looks,
  items,
  parseReport,
  stageAt,
  stages,
  summary,
  type Grade,
  type Report,
} from "./assessment";
import { cameras, createScene, duration, recommended } from "./scene";
import { serveDocument } from "./document";
import { poster } from "./poster";
import { gradeColor, type Marker } from "./markers";

const paths = {
  play: "M6 4l13 8-13 8Z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4Z",
  before: "M5 5v14M19 5 8 12l11 7Z",
  after: "M19 5v14M5 5l11 7-11 7Z",
  next: "m9 6 6 6-6 6",
  back: "m15 6-6 6 6 6",
  orbit: "M5 7a9 5 0 1 0 14 0M9 4l-5 3 5 3M12 9v10",
  trail: "M2 19Q9-7 20 9M22 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  share: "M14 7V3l7 7-7 7v-4q-6 0-11 7 0-12 11-13Z",
  plus: "M12 4v16M4 12h16",
  close: "M5 5l14 14M5 19 19 5",
  target: "M21 12a9 9 0 1 1-9-9m4 9a4 4 0 1 1-4-4m0 4 9-9m-4 0v4h4",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0",
  cube: "m12 2 9 5v10l-9 5-9-5V7Zm0 10L3 7m9 5 9-5m-9 5v10",
  expand: "M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5",
  shrink: "M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5",
  zoom: "M20 20l-5-5m2-6a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM7 9h6m-3-3v6",
  tick: "m5 12 4 4L19 6",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={name === "play" || name === "pause" ? "currentColor" : "none"}
    >
      <path d={paths[name]} />
    </svg>
  );
}
const pad = (n: number) => String(n).padStart(2, "0");
const storageKey = "tennis-agent.serve-screen.v1";
const raw = document.getElementById("serve-data")!.textContent!;
const student = raw !== "null";
let local = !student;
function readInitial() {
  if (student) return parseReport(raw);
  try {
    const saved = localStorage.getItem(storageKey);
    return saved ? parseReport(saved) : blank();
  } catch {
    local = false;
    return blank();
  }
}
const initial = readInitial();
const focus = summary(initial).groups[0][0];
type Scene = Awaited<ReturnType<typeof createScene>>;
function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function ServeScreen() {
  const [report, setReport] = useState(initial);
  const [saved, setSaved] = useState(local);
  const [time, setTime] = useState(stages[focus?.s ?? 5].time);
  const [check, setCheck] = useState(focus?.i ?? 2);
  const [playing, play] = useState(false);
  const [resume, setResume] = useState(false);
  const [speed, setSpeed] = useState(0.25);
  const [trace, setTrace] = useState(true);
  const [close, setClose] = useState(false);
  const [full, setFull] = useState(false);
  const player = useRef<HTMLElement>(null);
  const [view, setView] = useState<{ yaw: number; pitch: number }>();
  const [portrait, setPortrait] = useState<{ yaw: number; pitch: number }>();
  const [scene, setScene] = useState<Scene>();
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [pins, setPins] = useState<Marker[]>([]);
  const [whole, setWhole] = useState(false);
  const [markers, setMarkers] = useState(true);
  const listBox = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState("");
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState<"new" | "share">();
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const film = useRef<HTMLDivElement>(null);
  const s = stageAt(time),
    stage = stages[s];
  const yaw = view?.yaw ?? (playing ? 1.75 : recommended[s]),
    pitch = view?.pitch ?? 0.115;
  const list = items.filter((item) => item.s === s);
  const current = list[check] ?? list[0];
  const chosen = report.marks[current.id];
  const tint = gradeColor(chosen) ?? "#c5f76b";
  const all = summary(report),
    here = summary(report, s);
  const update = (fields: Partial<Report>) => setReport({ ...report, ...fields });
  const toggleClose = useCallback(() => {
    if (playing) {
      play(false);
      setResume(true);
    }
    setPortrait(undefined);
    setClose((value) => !value);
  }, [playing]);
  function togglePortrait() {
    if (playing) {
      play(false);
      setResume(true);
    }
    setPortrait(portrait ? undefined : { yaw: -0.43, pitch: 0.05 });
  }
  function toggleFull() {
    if (!document.fullscreenEnabled) return;
    const request = document.fullscreenElement
      ? document.exitFullscreen()
      : player.current!.requestFullscreen();
    request.catch(() => setFull(document.fullscreenElement === player.current));
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (dialog || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.target instanceof Element && e.target.closest("input,select,textarea,[contenteditable]")) return;
      if (e.code === "KeyC") toggleClose();
      if (e.code === "KeyF") toggleFull();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [dialog, toggleClose]);

  useEffect(() => {
    if (!local) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(report));
    } catch {
      setSaved(false);
    }
  }, [report]);
  useEffect(() => {
    createScene(canvas.current!, overlay.current!).then(setScene);
    const sync = () => setFull(document.fullscreenElement === player.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const latestDraw = useRef<() => void>(null);
  useEffect(() => {
    if (!scene) return;
    setThumbs(scene.imagesFor(report.look));
  }, [scene, report.look]);
  useEffect(() => {
    if (!scene) return;
    latestDraw.current = () => {
      const dots = scene.draw({
        yaw,
        pitch,
        time,
        target: current.target,
        label: markers && !portrait ? current.label : "",
        left: report.left,
        portrait,
        trace: trace && !portrait,
        playing,
        close,
        look: report.look,
        checks: items
          .filter((it) => it.s === current.s)
          .map((it) => ({ target: it.target, grade: report.marks[it.id] })),
        selected: current.i,
      });
      setPins((prev) => (dots?.length ? dots : prev.length ? [] : prev));
    };
    latestDraw.current();
  }, [
    scene,
    time,
    yaw,
    pitch,
    current,
    report.left,
    portrait,
    trace,
    playing,
    close,
    report.look,
    report.marks,
    markers,
  ]);
  useEffect(() => {
    const box = listBox.current,
      row = box?.querySelector<HTMLElement>(".entry.active");
    if (!whole || !box || !row || playing) return;
    const y = row.offsetTop - box.offsetTop;
    if (y < box.scrollTop || y + row.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = y - box.clientHeight * 0.42;
  }, [whole, current, playing]);
  useEffect(() => {
    const surface = canvas.current!;
    let width = surface.clientWidth,
      height = surface.clientHeight;
    const refresh = () => latestDraw.current?.();
    const observer = new ResizeObserver(() => {
      if (width === surface.clientWidth && height === surface.clientHeight) return;
      width = surface.clientWidth;
      height = surface.clientHeight;
      refresh();
    });
    surface.addEventListener("webglcontextrestored", refresh);
    observer.observe(surface);
    return () => {
      surface.removeEventListener("webglcontextrestored", refresh);
      observer.disconnect();
    };
  }, [scene]);
  useEffect(() => {
    if (!playing) return;
    let id = 0,
      last = performance.now();
    const tick = (now: number) => {
      const delta = Math.max(0, Math.min(0.12, (now - last) / 1000));
      last = now;
      setTime((t) => Math.min(duration, t + speed * delta));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed]);
  useEffect(() => {
    if (playing) {
      setCheck(defaultItem(s));
      if (time >= duration) {
        play(false);
        setResume(false);
      }
    }
  }, [playing, s, time]);
  useEffect(() => {
    const strip = film.current!;
    const child = strip.children[s] as HTMLElement;
    const center = () => {
      strip.scrollLeft = child.offsetLeft - (strip.clientWidth - child.clientWidth) / 2;
    };
    const observer = new ResizeObserver(center);
    observer.observe(strip);
    center();
    return () => observer.disconnect();
  }, [s]);
  useEffect(() => {
    if (!dialog) return;
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, [dialog]);
  useEffect(() => {
    if (dialog !== "share" || !scene) return;
    let active = true;
    let url = "";
    poster(report, scene.imagesFor(report.look))
      .then((blob) => {
        if (active) {
          url = URL.createObjectURL(blob);
          setImage(url);
        }
      })
      .catch(() => setFailed(true));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [scene, dialog, report]);

  function jump(index: number, i = defaultItem(index)) {
    play(false);
    setPortrait(undefined);
    setMarkers(true);
    setResume(false);
    setTime(stages[index].time);
    setCheck(i);
  }
  function seek(t: number) {
    const value = Math.max(0, Math.min(duration, t));
    play(false);
    setResume(true);
    setTime(value);
    setCheck(defaultItem(stageAt(value)));
  }
  function toggle() {
    if (playing) {
      play(false);
      setResume(true);
      return;
    }
    if (!resume || time === duration) setTime(0);
    setPortrait(undefined);
    setClose(false);
    play(true);
  }
  function rate(item: typeof current, grade: Grade) {
    if (student) return;
    jump(item.s, item.i);
    const marks = { ...report.marks };
    if (grade === marks[item.id]) delete marks[item.id];
    else marks[item.id] = grade;
    update({ marks });
  }
  const filename = (report.name.trim().replace(/[\\/:*?"<>|]/g, "") || "网球") + "-发球八阶段";
  function exportStudent() {
    const html = serveDocument(
      document.getElementById("serve-css")!.textContent!,
      document.getElementById("serve-app")!.textContent!,
      report,
    );
    saveFile(new Blob([html], { type: "text/html;charset=utf-8" }), filename + ".html");
  }
  function open(which: "share" | "new") {
    play(false);
    setImage("");
    setFailed(false);
    setDialog(which);
  }
  const next = items.find((it) => !report.marks[it.id]);
  return (
    <>
      <header>
        <div className="wrap head">
          <div className="title">
            <a className="brand" href={location.protocol === "file:" ? undefined : "/"}>
              <svg viewBox="0 0 32 32" width="31" height="31" aria-hidden="true">
                <circle cx="16" cy="16" r="15" fill="currentColor" />
                <path
                  d="M4 6Q19 17 28 6M4 26Q13 15 28 26"
                  fill="none"
                  stroke="#101820"
                  strokeWidth="2"
                  transform="rotate(-41 16 16)"
                />
              </svg>
              <b>
                TENNIS <em>AGENT</em>
              </b>
            </a>
            <h1>{student ? "发球八阶段" : "3D 发球评估"}</h1>
          </div>
          <div className="actions">
            {!student && (
              <button className="new" onClick={() => open("new")}>
                <Icon name="plus" />
                新评估
              </button>
            )}
            <button className="primary" onClick={() => open("share")}>
              <Icon name={student ? "download" : "share"} />
              {student ? "保存图解" : "发给学生"}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="meta">
          {student ? (
            <strong>
              {report.name ? report.name + " · " : ""}
              {all.count ? "发球评估报告" : "发球动作图解"}
            </strong>
          ) : (
            <label className="name">
              <Icon name="user" />
              <input
                aria-label="学员姓名"
                maxLength={20}
                placeholder="输入学员姓名"
                value={report.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
          )}
          {student ? (
            all.count > 0 && <span>{report.date}</span>
          ) : (
            <input
              type="date"
              aria-label="评估日期"
              value={report.date}
              onChange={(e) => {
                if (e.target.value && e.target.value.length === 10) update({ date: e.target.value });
              }}
            />
          )}
          <select
            aria-label="持拍手"
            value={report.left ? "left" : "right"}
            onChange={(e) => update({ left: e.target.value === "left" })}
          >
            <option value="right">右手持拍</option>
            <option value="left">左手持拍</option>
          </select>
          {!student && <span className="stored">{saved ? "草稿保存在本机" : "草稿无法保存，请及时导出"}</span>}
        </div>
        <div className="layout">
          <section ref={player} className="player panel" aria-label="3D 发球回放">
            {scene && !scene.fallback && (
              <div className="looks">
                {looks.map((look, id) => (
                  <button key={look} aria-pressed={report.look === id} onClick={() => update({ look: id })}>
                    <i />
                    {look}
                  </button>
                ))}
                <button className="portrait" aria-pressed={!!portrait} onClick={togglePortrait}>
                  <Icon name="user" />
                  人物特写
                </button>
              </div>
            )}
            <div
              className={portrait ? "viewport portraitView" : "viewport"}
              onDoubleClick={(e) => {
                if (!(e.target as Element).closest("button")) toggleClose();
              }}
              onPointerDown={(e) => {
                if ((e.target as Element).closest("button")) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, ...(portrait ?? { yaw, pitch }) };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (d)
                  (portrait ? setPortrait : setView)({
                    yaw: d.yaw + (e.clientX - d.x) * 0.012 * (report.left ? 1 : -1),
                    pitch: Math.max(
                      portrait ? -0.34 : -0.06,
                      Math.min(0.88, d.pitch + (e.clientY - d.y) * 0.008),
                    ),
                  });
              }}
              onLostPointerCapture={() => (drag.current = null)}
            >
              <canvas ref={canvas} aria-hidden="true" />
              <canvas
                ref={overlay}
                role="img"
                aria-label={
                  stage.name +
                  (portrait ? " · 人物特写" : "动作示范 · " + current.label + (chosen ? " · " + chosen : ""))
                }
              />
              {!portrait &&
                pins.map(({ index, x, y, color }) => {
                  const entry = list[index];
                  if (!entry) return null;
                  const level = report.marks[entry.id];
                  return (
                    <button
                      className="pin"
                      key={entry.id}
                      onClick={() => jump(entry.s, index)}
                      aria-label={"定位" + entry.label}
                      title={entry.label + (level ? " · " + level : "")}
                      style={{ left: x, top: y, "--tint": color } as CSSProperties}
                    >
                      <b className={level ? "marked" : ""}>{index + 1}</b>
                    </button>
                  );
                })}
              {!scene && <div className="loading">载入发球动作…</div>}
              {portrait ? (
                <div className="viewFoot">
                  <span>
                    <Icon name="orbit" />
                    拖动旋转
                  </span>
                  <button onClick={togglePortrait}>
                    <Icon name="back" />
                    返回动作
                  </button>
                </div>
              ) : (
                <>
                  <div className="viewHead">
                    <button
                      className="showMarks"
                      title="显示或隐藏评分点"
                      aria-pressed={markers}
                      onClick={() => setMarkers(!markers)}
                    >
                      <Icon name="target" />
                      <span>{scene?.fallback ? "骨架示意" : "评分点"}</span>
                    </button>
                    <div className="switch">
                      <button aria-pressed={!view} onClick={() => setView(undefined)}>
                        推荐
                      </button>
                      {Object.entries(cameras).map(([label, yaw]) => (
                        <button
                          key={label}
                          aria-pressed={view?.yaw === yaw}
                          onClick={() => setView({ yaw, pitch: 0.115 })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="viewFoot">
                    <span>
                      <Icon name="orbit" />
                      {pins.length ? "点编号 · 拖动旋转" : "拖动旋转"}
                    </span>
                    <span>
                      <button aria-pressed={close} title="双击画面或按 C 切换近景" onClick={toggleClose}>
                        <Icon name="zoom" />
                        近景
                      </button>
                      <button aria-pressed={trace} onClick={() => setTrace(!trace)}>
                        <Icon name="trail" />
                        轨迹
                      </button>
                    </span>
                  </div>
                </>
              )}
            </div>
            <div className="direct" style={{ "--tint": tint } as CSSProperties}>
              <button
                aria-label="上一个观察项"
                onClick={() => jump(s, (current.i + list.length - 1) % list.length)}
              >
                <Icon name="back" />
              </button>
              <strong aria-live="polite">
                <b>{current.i + 1}</b>
                {current.label}
              </strong>
              <button aria-label="下一个观察项" onClick={() => jump(s, (current.i + 1) % list.length)}>
                <Icon name="next" />
              </button>
              {student ? (
                <span>{chosen ?? "跟练"}</span>
              ) : (
                <div role="group" aria-label="当前动作评分">
                  {grades.map((grade, i) => (
                    <button
                      key={grade}
                      style={{ "--level": colors[i] } as CSSProperties}
                      onClick={() => rate(current, grade)}
                      aria-label={"当前项评为" + grade}
                      aria-pressed={chosen === grade}
                    >
                      {grade}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="controls">
              <button
                className="play"
                aria-label={playing ? "暂停" : resume && time < duration ? "继续播放" : "播放完整发球"}
                onClick={toggle}
              >
                <Icon name={playing ? "pause" : "play"} />
              </button>
              <button aria-label="上一帧" onClick={() => seek(time - 0.02)}>
                <Icon name="before" />
              </button>
              <button aria-label="下一帧" onClick={() => seek(time + 0.02)}>
                <Icon name="after" />
              </button>
              <input
                type="range"
                aria-label="发球时间"
                min={0}
                max={duration}
                step=".01"
                value={time}
                style={{ "--pct": (time / duration) * 100 + "%" } as CSSProperties}
                onChange={(e) => seek(Number(e.target.value))}
              />
              <span>
                {time.toFixed(2)}
                <small> / {duration.toFixed(2)} s</small>
              </span>
              <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                {[0.1, 0.25, 0.5, 1].map((n) => (
                  <option value={n} key={n}>
                    {n}×
                  </option>
                ))}
              </select>
              {document.fullscreenEnabled && (
                <button
                  aria-label={full ? "退出全屏" : "全屏演示"}
                  title={full ? "退出全屏 (F)" : "全屏演示 (F)"}
                  onClick={toggleFull}
                >
                  <Icon name={full ? "shrink" : "expand"} />
                </button>
              )}
            </div>
          </section>

          <section className="panel rating" style={{ "--tint": tint } as CSSProperties}>
            <div className="ratingTitle">
              <strong>{student && !all.count ? "观察清单" : "动作评分表"}</strong>
              <span>{all.count} / 31</span>
              <button onClick={() => setWhole(!whole)} aria-pressed={whole}>
                {whole ? "仅看本阶段" : "31 项总表"}
              </button>
            </div>
            <div className="progress">
              {items.map((item) => (
                <i key={item.id} style={{ background: gradeColor(report.marks[item.id]) }} />
              ))}
            </div>
            <div className="ratingHead">
              <div>
                <p className="kicker">
                  STAGE {pad(s + 1)} <i /> {stage.phase}
                </p>
                <h2>{stage.name}</h2>
              </div>
              <button aria-label="上一阶段" onClick={() => jump((s + 7) % 8)}>
                <Icon name="back" />
              </button>
              <button aria-label="下一阶段" onClick={() => jump((s + 1) % 8)}>
                <Icon name="next" />
              </button>
            </div>
            <div className="checks">
              <div className="row legend">
                <span>
                  观察项{" "}
                  {(!student || all.count > 0) && (
                    <small>
                      {here.count}/{here.total}
                    </small>
                  )}
                </span>
                {student ? (
                  <span>点选查看示范</span>
                ) : (
                  grades.map((g, i) => (
                    <span key={g} style={{ color: colors[i] }}>
                      {g}
                    </span>
                  ))
                )}
              </div>
              <div className={whole ? "allRows" : "stageRows"} ref={listBox}>
                {(whole ? items : list).map((item) => {
                  const grade = report.marks[item.id];
                  return (
                    <div key={item.id}>
                      {whole && item.i === 0 && (
                        <button className="stageGroup" onClick={() => jump(item.s)}>
                          {pad(item.s + 1)}　{stages[item.s].name}
                          <small>
                            {summary(report, item.s).count} / {stages[item.s].checks.length}
                          </small>
                        </button>
                      )}
                      <div className={"row entry" + (current.id === item.id ? " active" : "")}>
                        <button
                          className="label"
                          aria-label={item.label}
                          onClick={() => {
                            jump(item.s, item.i);
                            if (window.innerWidth <= 820) player.current?.scrollIntoView({ block: "center" });
                          }}
                          aria-pressed={current.id === item.id}
                        >
                          <i style={{ color: gradeColor(grade) }}>{item.i + 1}</i>
                          {item.label}
                        </button>
                        {student ? (
                          <button
                            className="result"
                            onClick={() => jump(item.s, item.i)}
                            style={{ color: grade ? colors[grades.indexOf(grade)] : undefined }}
                          >
                            {grade ?? (all.count ? "未评" : "")}
                            <Icon name="next" />
                          </button>
                        ) : (
                          grades.map((g, i) => (
                            <button
                              key={g}
                              aria-label={item.label + " · " + g}
                              aria-pressed={grade === g}
                              className="grade"
                              style={{ "--grade": colors[i] } as CSSProperties}
                              onClick={() => rate(item, g)}
                            >
                              <span>{grade === g && <Icon name="tick" />}</span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="cue">
              <strong>
                <Icon name="target" />
                {current.label}
                {chosen && <span> · {chosen}</span>}
              </strong>
              <p>{current.cue}</p>
            </div>
            {!student && (
              <button className="continue" onClick={() => (next ? jump(next.s, next.i) : open("share"))}>
                {next
                  ? here.count === 0 && all.count === 0
                    ? "从第 1 项开始评估"
                    : "跳到首个未评项"
                  : "查看报告"}
                <Icon name="next" />
              </button>
            )}
            {student && (
              <div className="drill">
                <strong>场上练习</strong>
                <p>{stage.drill}</p>
              </div>
            )}
          </section>

          <section className="sequence">
            <div className="sequenceHead">
              <h2>发球八阶段</h2>
              {(!student || all.count > 0) && (
                <span>
                  已评 <b>{all.count}</b> / {all.total} 项
                </span>
              )}
            </div>
            <div className="strip" ref={film}>
              {stages.map((step, index) => {
                const marks = items.filter((it) => it.s === index).map((it) => report.marks[it.id]);
                return (
                  <button key={index} className="tile" aria-pressed={s === index} onClick={() => jump(index)}>
                    <span className="num">{pad(index + 1)}</span>
                    <span
                      className="pose"
                      style={{
                        backgroundImage: thumbs[index] ? "url(" + thumbs[index] + ")" : undefined,
                        transform: report.left ? "scaleX(-1)" : "",
                      }}
                    />
                    <strong>{step.name}</strong>
                    {(!student || all.count > 0) && (
                      <span className="meter">
                        {marks.map((g, i) => (
                          <i key={i} style={{ background: g ? colors[grades.indexOf(g)] : undefined }} />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
        <section className="review panel">
          <div>
            <h2>{student && !all.count ? "跟练方法" : "评估概览"}</h2>
            {(!student || all.count > 0) && (
              <div className="stats">
                {[...grades, "未评"].map((g, i) => (
                  <span key={g}>
                    <i style={{ background: colors[i] }} />
                    {g} <b>{all.groups[i]?.length ?? all.total - all.count}</b>
                  </span>
                ))}
              </div>
            )}
            {all.groups[0].length > 0 ? (
              <div className="focus">
                优先练习
                {all.groups[0].map((it) => (
                  <button
                    key={it.id}
                    onClick={() => {
                      jump(it.s, it.i);
                      canvas.current?.scrollIntoView({ block: "center" });
                    }}
                  >
                    {it.label} ↗
                  </button>
                ))}
              </div>
            ) : (
              <p>
                {student
                  ? "先看完整动作，再点选阶段和观察项。拖动球员，可以从不同角度观察。"
                  : "对照学员的几次发球，逐项选择等级。再点一次可以取消，没看清的项目留空。"}
              </p>
            )}
            {!student && (
              <p className="practice">
                <b>{stage.name}练习</b>　{stage.drill}
              </p>
            )}
          </div>
          {!student ? (
            <label>
              <strong>教练留言</strong>
              <textarea
                aria-label="教练留言"
                value={report.note}
                maxLength={180}
                onChange={(e) => update({ note: e.target.value })}
                placeholder="写下学员做得好的地方，以及下次练球的目标…"
              />
            </label>
          ) : (
            report.note && (
              <div>
                <h2>教练留言</h2>
                <p className="note">{report.note}</p>
              </div>
            )
          )}
        </section>
        <footer>
          <p>
            参考{" "}
            <a href="https://www.kovacsinstitute.com/servescreen" target="_blank" rel="noreferrer">
              Kovacs Institute 发球清单
            </a>{" "}
            与{" "}
            <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3445225/" target="_blank" rel="noreferrer">
              八阶段模型
            </a>
            ，中文提示和练习由 Tennis Agent 编写。评级由教练填写，三档分别表示需要调整、基本做到和稳定完成。
          </p>
          <p>动作、握拍与球路为教学示意，左手为镜像。此示范未经教练认证，不能用于测量学员的角度或速度。</p>
          <details>
            <summary>动作数据与授权</summary>
            <p>
              球员模型 MakeHuman / Quaternius · CC0。身体动作改编自 J. D. Pulgarin-Giraldo, A. M. Alvarez-Meza,
              L. G. Melo-Betancourt, S. Ramos-Bermudez, G. Castellanos-Dominguez 的{" "}
              <a href="https://github.com/jdpulgarin/Tennis-MoCap">Tennis-MoCap</a>，jarua
              发球片段经裁剪、重定向及镜像，沿用{" "}
              <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>。球拍旋转改编自
              Durlind, Martinez-Hernandez &amp; Assaf (2025) 的{" "}
              <a href="https://researchdata.bath.ac.uk/1454/">University of Bath 发球数据</a> 4D_4，
              <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>。
              <a href="https://github.com/stevenchendan/Tennis-Agent/blob/main/frontend/public/models/tennis/mocap/ATTRIBUTION.md">
                来源和处理方法
              </a>
            </p>
          </details>
        </footer>
      </main>
      {dialog && (
        <dialog
          ref={modal}
          onCancel={() => setDialog(undefined)}
          aria-label={dialog === "new" ? "新评估" : "报告预览"}
        >
          <div className="dialogHead">
            <h2>{dialog === "new" ? "开始新评估？" : student ? "保存图解" : "发给学生"}</h2>
            <button aria-label="关闭" onClick={() => setDialog(undefined)}>
              <Icon name="close" />
            </button>
          </div>
          {dialog === "new" ? (
            <>
              <p>这会清空当前姓名、评级和留言。请先把需要保留的报告保存到本机。</p>
              <button
                className="primary"
                onClick={() => {
                  setReport(blank());
                  jump(0);
                  setDialog(undefined);
                }}
              >
                清空并开始
              </button>
            </>
          ) : (
            <>
              <p>
                {student
                  ? "长按图片或下载到相册。"
                  : "图片适合发微信。学员版 HTML 含 3D 回放和本次评语，下载后用浏览器打开。请核对学员信息后自行发送。"}
              </p>
              <div className="exports">
                {image && (
                  <a className="primary" href={image} download={filename + ".png"}>
                    <Icon name="download" />
                    保存长图
                  </a>
                )}
                {!student && (
                  <button onClick={exportStudent}>
                    <Icon name="cube" />
                    下载学员版 HTML
                  </button>
                )}
              </div>
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element -- This Blob URL also works in a standalone file.
                <img className="poster" src={image} alt="发球评估长图预览" />
              ) : (
                <p>{failed ? "图片生成失败，请使用浏览器重新打开页面。" : "正在制作长图…"}</p>
              )}
            </>
          )}
        </dialog>
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(<ServeScreen />);
