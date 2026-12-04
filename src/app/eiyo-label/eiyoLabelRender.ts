// 栄養成分表示のラベル1枚分の絵を、ブラウザの中（canvas）で描く。画面の見本とPDFの両方で使う。

import { SHEET_OPTIONS } from "../kome-label/komeLabelData";
import { JIS_PT_MM } from "../kome-label/komeLabelRender";
import type { LabelValues } from "./eiyoLabelData";

// 用紙は「お米のラベルづくり」と同じA4 10面
export const SHEET = SHEET_OPTIONS.find((s) => s.value === "10")!;

// 文字の大きさ（ポイント）。決まりの下限は8ポイント
export const LABEL_PT = 10;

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

export function renderLabel(canvas: HTMLCanvasElement, unit: string, values: LabelValues, dpi: number) {
  canvas.width = Math.round((SHEET.wMm * dpi) / 25.4);
  canvas.height = Math.round((SHEET.hMm * dpi) / 25.4);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  // mm を画素にする倍率（ctx.scale で縮めて描くと、字の間隔が丸められて不ぞろいになる）
  const mm = W / SHEET.wMm;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const rowH = 5.3 * mm;
  const boxW = 58 * mm;
  const boxH = rowH * 7 + mm;
  const pad = 3 * mm;
  const x = (W - boxW) / 2;
  const y = (H - boxH - rowH) / 2;
  const rowY = (k: number) => y + mm / 2 + rowH * (k + 0.5);

  ctx.fillStyle = "#000000";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 0.3 * mm;
  ctx.strokeRect(x, y, boxW, boxH);
  ctx.font = `400 ${LABEL_PT * JIS_PT_MM * mm}px "${FAMILY}", sans-serif`;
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
