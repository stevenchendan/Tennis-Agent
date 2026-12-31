// One observation per row of the public KI Serve Checklist. Labels and cues are
// written for students. The landmarks and times are editorial, specific to our clip.
export const grades = ["需关注", "良好", "优秀"] as const;
export const looks = ["湖畔手绘", "暮空动画", "夜场漫画"] as const;
export type Grade = (typeof grades)[number];
export const colors = ["#ff947c", "#68c9ff", "#c5f76b"];
export type Target = number | "racket" | "ball";
type Check = { label: string; target: Target; cue: string };
type Stage = { name: string; phase: string; time: number; drill: string; checks: Check[] };
const check = (label: string, target: Target, cue: string) => ({ label, target, cue });
export const stages: Stage[] = [
  {
    name: "起始站位",
    phase: "准备期",
    time: 0,
    drill: "在底线后做 5 次起拍准备，每次停一下，检查脚位和握拍。",
    checks: [
      check("双脚站位", 12, "站在底线后，前脚指向网柱附近，重心放在两脚之间。"),
      check("握拍方式", 9, "像握锤子一样用大陆式握拍，起拍时让手指保持放松。"),
    ],
  },
  {
    name: "抛球出手",
    phase: "准备期",
    time: 0.24,
    drill: "选定同一种发球和目标，只抛不打 5 次。看球能否落在同一小块区域。",
    checks: [
      check("抛球方向", 6, "沿斜前方送球，观察抛球臂有没有直冲球网、带着身体提前转正。"),
      check("横向偏移", "ball", "从身后看球的位置。避免抛得太靠持拍侧，逼自己横着追球。"),
      check("出手不过高", 6, "从侧面看球离手的时刻，尽量别等手越过头顶才松开。"),
      check("抛球臂伸展", 5, "用肩膀带动整条手臂自然向上送球，手腕保持安静，手肘不用锁直。"),
      check("出手不过低", 6, "把球托到视线附近再放开，留意球是否在眼睛下方就离手。"),
    ],
  },
  {
    name: "屈膝蓄力",
    phase: "准备期",
    time: 0.9,
    drill: "徒手慢做 5 次奖杯姿势，每次停两秒，感觉双脚支撑住身体。",
    checks: [
      check("前髋位置", 10, "前髋自然向场内移动，保留后脚的支撑，别把重量都压到前腿上。"),
      check("后脚路径", 15, "后脚可以靠拢也可以留在原位，观察它有没有绕过前脚。"),
      check("屈膝启动", 11, "抛球臂上升时，让双膝自然弯曲，准备向上蹬地。"),
      check("屈膝深度", 14, "找到能顺畅蹬起的深度。如果蹲下后还要停一下才起身，试着蹲浅一点。"),
      check("髋部转动", 0, "髋部随转体蓄力，感觉胸口和髋部一起侧向球场。"),
      check("后腿支撑", 14, "在蹬地之前，感受后脚还有压力，后腿能参与向上发力。"),
      check("持拍肘不下垂", 8, "从侧后方看，抬起持拍侧上臂，留出肘与身体之间的空间。"),
      check("持拍肘不过高", 8, "让上臂顺着两肩的斜线延伸，别为了抬肘而耸肩。"),
      check("掌心与拍面", "racket", "观察引拍时的拍面，避免掌心朝天、像托盘一样托着球拍。"),
    ],
  },
  {
    name: "引拍下沉",
    phase: "准备期",
    time: 1.12,
    drill: "从奖杯姿势开始，慢做 5 次向上挥拍，让拍头自然落到身后再上提。",
    checks: [
      check("侧身保持", 0, "拍头下落时，留意髋和胸口是否已经完全转向球网。"),
      check("胸背转动", 8, "上身转动时，持拍肘向上走，让拍头顺势落后，别用手硬压球拍。"),
      check("腰背姿态", 1, "向上找球，感受胸口抬起、腹部有支撑，避免刻意把腰往后折。"),
    ],
  },
  {
    name: "挥拍加速",
    phase: "加速期",
    time: 1.22,
    drill: "做 5 次慢速空挥，听挥拍声是否集中在接近击球的位置。",
    checks: [
      check("转体时机", 7, "向上蹬伸时，让持拍肩接着向前上方转，留意有没有过早转向球网。"),
      check("拍沿先行", "racket", "向上挥时先让拍框边缘带路，再转向击球面，别用掌心推球。"),
    ],
  },
  {
    name: "高点击球",
    phase: "加速期",
    time: 1.26,
    drill: "用一半力量发 5 个球，从侧面看，触球时身体和手臂能否向上伸展。",
    checks: [
      check("转体幅度", 7, "击球时让持拍肩向上、向前送，观察胸口有没有过早转过目标方向。"),
      check("躯干伸展", 1, "保持身体向上延伸到触球，再随球拍向前走，别急着低头弯腰。"),
      check("击球高度", "racket", "持拍手向上够球，在拍面接近最高点时触球，手肘不用锁直。"),
      check("侧向平衡", 0, "从后面看，击球时上身保持控制，避免为追球而整个人倒向一侧。"),
      check("手臂与肩线", 8, "从后面看，手臂顺着倾斜的肩线向上延伸，给头和手臂之间留出空间。"),
    ],
  },
  {
    name: "随挥减速",
    phase: "随挥期",
    time: 1.36,
    drill: "放慢节奏做 5 次完整挥拍，感受拍头在触球后继续向前再向下。",
    checks: [
      check("手臂旋转", 9, "观察拍面在触球后是否顺势转过来，让手臂自然延续旋转。"),
      check("上身控制", 1, "让身体随重心一起向前，胸口保持展开，别突然把上身折下去。"),
    ],
  },
  {
    name: "落地收拍",
    phase: "随挥期",
    time: 1.7,
    drill: "轻发 5 次，落地稳住一秒再回位。看看自己是否需要横跨一步找平衡。",
    checks: [
      check("屈膝缓冲", 11, "落地时膝盖自然弯曲，试着让脚落地的声音轻一点。"),
      check("落地点前后", 12, "从侧面观察，向前发力后重心是否进入场内，避免向后退着落地。"),
      check("落地点左右", 12, "从后方看落脚点，沿发球方向保持平衡，留意是否明显偏向非持拍侧。"),
    ],
  },
];
export const items = stages.flatMap((stage, s) =>
  stage.checks.map((item, i) => ({ ...item, s, i, id: `${s + 1}.${i + 1}` })),
);

export type Report = {
  look: number;
  reflections: boolean;
  name: string;
  date: string;
  left: boolean;
  note: string;
  marks: Partial<Record<string, Grade>>;
};
export function blank(): Report {
  const now = new Date();
  return {
    look: 0,
    reflections: true,
    name: "",
    date: new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    left: false,
    note: "",
    marks: {},
  };
}

export function parseReport(raw: string): Report {
  const data = JSON.parse(raw);
  if (
    typeof data?.name !== "string" ||
    typeof data?.note !== "string" ||
    typeof data?.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
    typeof data?.left !== "boolean" ||
    !data.marks ||
    Array.isArray(data.marks) ||
    typeof data.marks !== "object"
  )
    throw new Error("Invalid report");
  const marks: Report["marks"] = {};
  for (const [key, value] of Object.entries(data.marks)) {
    const grade = grades.find((g) => g === value);
    if (!grade || !items.some((it) => it.id === key)) throw new Error("Invalid grade");
    marks[key] = grade;
  }
  const look = Number.isInteger(data.look) && looks[data.look] ? data.look : 0;
  return {
    name: data.name.slice(0, 20),
    date: data.date,
    left: data.left,
    note: data.note.slice(0, 180),
    marks,
    look,
    reflections: data.reflections !== false,
  };
}

export function summary(report: Report, stage?: number) {
  const list = stage === undefined ? items : items.filter((it) => it.s === stage);
  const groups = grades.map((grade) => list.filter((it) => report.marks[it.id] === grade));
  return { total: list.length, count: groups.reduce((n, group) => n + group.length, 0), groups };
}

export const defaultItem = (s: number) => (s === 5 ? 2 : 0);
export function stageAt(time: number) {
  const next = stages.findIndex((stage, i) => i && time < (stages[i - 1].time + stage.time) / 2);
  return next === -1 ? stages.length - 1 : next - 1;
}
