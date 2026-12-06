// 栄養成分表示のラベル1枚分の絵を、ブラウザの中（canvas）で描く。画面の見本とPDFの両方で使う。

import { SHEET_OPTIONS } from "../kome-label/komeLabelData";
import { JIS_PT_MM } from "../kome-label/komeLabelRender";
import type { LabelValues } from "./eiyoLabelData";

// A4の用紙に、同じ大きさのラベルが並んでいるもの（寸法はmm）
export type Sheet = {
  cols: number;
  rows: number;
  wMm: number;
  hMm: number;
  leftMm: number;
  topMm: number;
  gapXMm: number;
  gapYMm: number;
};

const TEN = SHEET_OPTIONS.find((s) => s.value === "10")!;

// 10面は「お米のラベルづくり」と同じ用紙。18面はエレコム EDT-ECNL18S50 / EDT-ECNL18S22（宛名表示ラベル）
export const SHEETS = {
  "10": { cols: TEN.cols, rows: TEN.rows, wMm: TEN.wMm, hMm: TEN.hMm, leftMm: TEN.leftMm, topMm: TEN.topMm, gapXMm: 0, gapYMm: 0 },
  "18": { cols: 3, rows: 6, wMm: 70, hMm: 42.3, leftMm: 0, topMm: 21.6, gapXMm: 0, gapYMm: 0 },
} satisfies Record<string, Sheet>;

// 文字の大きさ（ポイント）。ふだんは10ポイント。小さいラベルでは縮め、決まりの下限の8ポイントまで下げられる
export const LABEL_PT = 10;
export const MIN_PT = 8;
// ラベルの端から、枠と文字を最低これだけ離す（印刷のずれや、角の丸みに備える）
const EDGE_MM = 2;

const FAMILY = "EiyoLabel Sans";
let loading: Promise<void> | null = null;

// お米のラベルと同じ Noto Sans JP。読めないときは端末のゴシック体で描く
export function loadLabelFont(): Promise<void> {
  loading ??= (async () => {
    const face = new FontFace(FAMILY, 'url(/fonts/kome-label/NotoSansJP-subset.woff2) format("woff2")', { weight: "100 900" });
    document.fonts.add(face);
    await face.load();
  })().catch(() => {
    loading = null;
  });
  return loading;
}

export function labelRows(v: LabelValues): [string, string][] {
  return [
    ["熱量", `${v.kcal}kcal`],
    ["たんぱく質", `${v.protein}g`],
    ["脂質", `${v.fat}g`],
    ["炭水化物", `${v.carb}g`],
    ["食塩相当量", `${v.salt}g`],
  ];
}

// 文字の幅のめやす（文字の大きさを1としたとき）。数字や英字は日本語の字より細いが、多めに見ておく
function textEm(text: string): number {
  return [...text].reduce((a, c) => a + (c.charCodeAt(0) > 0xff ? 1 : 0.62), 0);
}

// pt ポイントの文字で描くときの、枠の大きさなど（mm）。10ポイントのときが今までの10面の形
function geometry(pt: number, unit: string, values: LabelValues) {
  const s = pt / LABEL_PT;
  const rowH = 5.3 * s;
  const pad = 3 * s;
  const em = pt * JIS_PT_MM;
  const need =
    Math.max(textEm("栄養成分表示"), textEm(unit), ...labelRows(values).map(([n, v]) => textEm(n) + textEm(v) + 1)) * em + pad * 2;
  const boxW = Math.max(58 * s, need);
  const boxH = rowH * 7 + s;
  // 枠の下に「（推定値）」の1行が付く
  return { s, rowH, pad, boxW, boxH, totalH: boxH + rowH };
}

// ラベル1枚に入る、いちばん大きい文字（10ポイントまで、0.1ポイント刻み）。8ポイントでも入らなければ null
export function fitLabelPt(size: { wMm: number; hMm: number }, unit: string, values: LabelValues): number | null {
  for (let t = LABEL_PT * 10; t >= MIN_PT * 10; t--) {
    const g = geometry(t / 10, unit, values);
    if (g.boxW <= size.wMm - EDGE_MM * 2 && g.totalH <= size.hMm - EDGE_MM * 2) return t / 10;
  }
  return null;
}

export function renderLabel(
  canvas: HTMLCanvasElement,
  size: { wMm: number; hMm: number },
  pt: number,
  unit: string,
  values: LabelValues,
  dpi: number,
) {
  canvas.width = Math.round((size.wMm * dpi) / 25.4);
  canvas.height = Math.round((size.hMm * dpi) / 25.4);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  // mm を画素にする倍率（ctx.scale で縮めて描くと、字の間隔が丸められて不ぞろいになる）
  const mm = W / size.wMm;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const g = geometry(pt, unit, values);
  const rowH = g.rowH * mm;
  const boxW = g.boxW * mm;
  const boxH = rowH * 7 + g.s * mm;
  const pad = g.pad * mm;
  const x = (W - boxW) / 2;
  const y = (H - boxH - rowH) / 2;
  const rowY = (k: number) => y + (g.s * mm) / 2 + rowH * (k + 0.5);

  ctx.fillStyle = "#000000";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 0.3 * mm;
  ctx.strokeRect(x, y, boxW, boxH);
  ctx.font = `400 ${pt * JIS_PT_MM * mm}px "${FAMILY}", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText("栄養成分表示", W / 2, rowY(0));
  ctx.fillText(unit, W / 2, rowY(1));
  labelRows(values).forEach(([name, value], k) => {
    ctx.textAlign = "left";
    ctx.fillText(name, x + pad, rowY(k + 2));
    ctx.textAlign = "right";
    ctx.fillText(value, x + boxW - pad, rowY(k + 2));
  });
  ctx.textAlign = "left";
  ctx.fillText("（推定値）", x, y + boxH + rowH * 0.55);
}
