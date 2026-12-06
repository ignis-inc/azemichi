// 「栄養成分表示ラベルづくり」の計算。
// 熱量の式は、消費者庁「食品表示基準について」別添 栄養成分等の分析方法等「35 熱量（１）修正アトウォーター法」、
// 丸め方と「0」の決まりは「栄養成分表示のためのガイドライン 第6版」（26・32・45〜47ページ）に合わせている。

import type { Sheet } from "./eiyoLabelRender";

export const DATA_URL = "/data/eiyo-seibun-2023.json";

// 可食部100gあたりの値。null は成分表で「-」（未測定）のもの
export type Food = {
  id: string;
  name: string;
  kcalTable: number | null; // 成分表の熱量（見比べる用。計算には使わない）
  protein: number | null;
  fat: number | null;
  carb: number | null;
  fiber: number | null; // 5項目だけの表示では、熱量の計算に使わない
  sodium: number | null; // mg
  salt: number | null;
  alcohol: number | null;
  half: boolean; // 熱量を0.5倍にする食品（きのこ類・藻類・こんにゃく・きくいも）
};

type FoodFile = { columns: string[]; foods: (string | number | null)[][] };

export function parseFoods(file: FoodFile): Food[] {
  return file.foods.map((row) => {
    const f = Object.fromEntries(file.columns.map((c, k) => [c, row[k]]));
    return { ...f, half: f.half === 1 } as Food;
  });
}

export type Nutrients = { kcal: number; protein: number; fat: number; carb: number; sodium: number };

// 可食部100gあたりの計算用の値。計算に必要な値が未測定の食品は null
export function nutrientsOf(f: Food): Nutrients | null {
  // ナトリウムが未測定でも、食塩相当量があれば逆算する
  const sodium = f.sodium ?? (f.salt === null ? null : (f.salt * 1000) / 2.54);
  if (f.protein === null || f.fat === null || f.carb === null || sodium === null) return null;
  // アルコールは、入っていない食品では測っていない（「-」）ので0とみなす
  const kcal = (f.protein * 4 + f.fat * 9 + f.carb * 4) * (f.half ? 0.5 : 1) + (f.alcohol ?? 0) * 7;
  return { kcal, protein: f.protein, fat: f.fat, carb: f.carb, sodium };
}

export type Ingredient = { food: Food; grams: number };
export type LabelValues = { kcal: string; protein: string; fat: string; carb: string; salt: string };
export type CalcResult = { ok: true; per100: Nutrients; label: LabelValues } | { ok: false; error: string };

// 材料の重さ（皮や種を除く）と出来上がりの重さから、表示する値を出す。
// unitGrams は表示する単位の重さ（100gあたりなら100、1袋50gあたりなら50）
export function calcLabel(ingredients: Ingredient[], finishedGrams: number, unitGrams: number): CalcResult {
  const weights = [finishedGrams, unitGrams, ...ingredients.map((x) => x.grams)];
  if (!ingredients.length || !weights.every((g) => Number.isFinite(g) && g > 0)) {
    return { ok: false, error: "材料と重さを、0より大きい数で入力してください。" };
  }
  const total: Nutrients = { kcal: 0, protein: 0, fat: 0, carb: 0, sodium: 0 };
  const keys = Object.keys(total) as (keyof Nutrients)[];
  for (const { food, grams } of ingredients) {
    const n = nutrientsOf(food);
    if (!n) return { ok: false, error: `「${food.name}」は、成分表に測定されていない値があるため計算できません。` };
    for (const k of keys) total[k] += (n[k] * grams) / 100;
  }
  const per100 = { ...total };
  for (const k of keys) per100[k] = (total[k] * 100) / finishedGrams;
  return { ok: true, per100, label: toLabel(per100, unitGrams) };
}

// 「0と表示することができる量」は、1袋あたりで表示するときも100gあたりの値で決める
function toLabel(per100: Nutrients, unitGrams: number): LabelValues {
  const unit = (v: number) => (v * unitGrams) / 100;
  const gram = (v: number) => (isBelow(v, 0.5) ? "0" : roundText(unit(v), 1));
  return {
    kcal: isBelow(per100.kcal, 5) ? "0" : roundText(unit(per100.kcal), 0),
    protein: gram(per100.protein),
    fat: gram(per100.fat),
    carb: gram(per100.carb),
    // 食塩相当量は、ナトリウムが100gあたり5mg未満のとき0にできる
    salt: isBelow(per100.sodium, 5) ? "0" : roundText((unit(per100.sodium) * 2.54) / 1000, 1),
  };
}

// 小数の計算で出るごく小さな誤差（0.5 が 0.49999… になるなど）を消してから比べる
const clean = (v: number) => Number(v.toPrecision(12));
const isBelow = (v: number, limit: number) => clean(v) < limit;

// 四捨五入する。0になってしまうときは、0と書けないので有効数字1桁で出す（例：0.043 → 0.04）
function roundText(v: number, digits: number): string {
  const p = 10 ** digits;
  const r = Math.round(clean(v * p)) / p;
  return r === 0 ? String(Number(clean(v).toPrecision(1))) : r.toFixed(digits);
}

// 控えに書く、食品100gあたりの熱量の式（nutrientsOf の計算と同じ順番）
export function kcalFormula(f: Food): string {
  const base = `${f.protein}×4＋${f.fat}×9＋${f.carb}×4`;
  return (f.half ? `(${base})×0.5` : base) + (f.alcohol ? `＋${f.alcohol}×7` : "");
}

// ---- 入力内容 ----

export type SheetChoice = "10" | "18" | "custom";

// 「その他の用紙」の寸法。入力途中の値も保存できるよう、文字のまま持つ
export type CustomSheet = {
  wMm: string;
  hMm: string;
  cols: string;
  rows: string;
  topMm: string;
  leftMm: string;
  gapXMm: string;
  gapYMm: string;
};

const EMPTY_CUSTOM: CustomSheet = { wMm: "", hMm: "", cols: "", rows: "", topMm: "0", leftMm: "0", gapXMm: "0", gapYMm: "0" };
const CUSTOM_KEYS = Object.keys(EMPTY_CUSTOM) as (keyof CustomSheet)[];

export const STORAGE_KEY = "azemichi-eiyo-label-v1";

// 重さは文字のまま持つ（空欄と0を区別し、入力途中の値も保存できるようにする）
export type Inputs = {
  mode: "" | "single" | "mix";
  singleId: string;
  items: { id: string; grams: string }[];
  finished: string;
  unit: "100" | "bag";
  bagGrams: string;
  offsetX: string;
  offsetY: string;
  sheet: SheetChoice;
  custom: CustomSheet;
};

export const EMPTY: Inputs = {
  mode: "", singleId: "", items: [], finished: "", unit: "100", bagGrams: "", offsetX: "0", offsetY: "0",
  sheet: "10", custom: EMPTY_CUSTOM,
};

// load/save はブラウザでのみ呼ばれる（page.tsx で ssr: false）
export function loadInputs(): Inputs {
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!d || typeof d !== "object") return EMPTY;
    const s = (k: keyof Inputs) => (typeof d[k] === "string" ? d[k] : (EMPTY[k] as string));
    return {
      mode: d.mode === "single" || d.mode === "mix" ? d.mode : "",
      singleId: s("singleId"),
      items: Array.isArray(d.items)
        ? d.items.filter((x: unknown) => {
            const it = x as { id?: unknown; grams?: unknown } | null;
            return typeof it?.id === "string" && typeof it.grams === "string";
          })
        : [],
      finished: s("finished"),
      unit: d.unit === "bag" ? "bag" : "100",
      bagGrams: s("bagGrams"),
      offsetX: s("offsetX"),
      offsetY: s("offsetY"),
      sheet: d.sheet === "18" || d.sheet === "custom" ? d.sheet : "10",
      custom: Object.fromEntries(
        CUSTOM_KEYS.map((k) => [k, typeof d.custom?.[k] === "string" ? d.custom[k] : EMPTY_CUSTOM[k]]),
      ) as CustomSheet,
    };
  } catch {
    return EMPTY;
  }
}

export function saveInputs(inputs: Inputs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(inputs));
  } catch {
    // 保存できなくても画面の入力は続けられる
  }
}

// 重さの入力を数にする（全角の数字もよい）。数字でない・0のときは null
export function parseGrams(text: string): number | null {
  const t = text.normalize("NFKC").trim();
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t) > 0 ? Number(t) : null;
}

// 寸法の入力を数にする（全角の数字もよい）。数字でなければ null
function parseNumber(text: string): number | null {
  const t = text.normalize("NFKC").trim();
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

export const A4 = { wMm: 210, hMm: 297 };

// 「その他の用紙」の入力を調べる。おかしいところがあれば、項目ごとの説明を返す
export function parseCustomSheet(c: CustomSheet): { sheet: Sheet; errors: [] } | { sheet: null; errors: string[] } {
  const errors: string[] = [];
  const size = (text: string, name: string) => {
    const v = parseNumber(text);
    if (v === null || v <= 0) errors.push(`${name}を、0より大きい数で入れてください。`);
    return v ?? 0;
  };
  const count = (text: string, name: string) => {
    const v = parseNumber(text);
    if (v === null || !Number.isInteger(v) || v < 1 || v > 30) errors.push(`${name}を、1から30までの整数で入れてください。`);
    return v ?? 0;
  };
  const space = (text: string, name: string) => {
    const v = parseNumber(text.trim() === "" ? "0" : text);
    if (v === null) errors.push(`${name}を、0以上の数で入れてください（ないときは0）。`);
    return v ?? 0;
  };
  const sheet: Sheet = {
    wMm: size(c.wMm, "1枚の横"),
    hMm: size(c.hMm, "1枚の縦"),
    cols: count(c.cols, "列の数"),
    rows: count(c.rows, "段の数"),
    topMm: space(c.topMm, "上の余白"),
    leftMm: space(c.leftMm, "左の余白"),
    gapXMm: space(c.gapXMm, "横のすき間"),
    gapYMm: space(c.gapYMm, "縦のすき間"),
  };
  if (errors.length) return { sheet: null, errors };
  // 小数の誤差で、ちょうど210mmのものがはみ出しと判定されないように、ごくわずかの余裕を見る
  const right = sheet.leftMm + sheet.cols * sheet.wMm + (sheet.cols - 1) * sheet.gapXMm;
  const bottom = sheet.topMm + sheet.rows * sheet.hMm + (sheet.rows - 1) * sheet.gapYMm;
  if (right > A4.wMm + 0.001) {
    errors.push(`横がA4（${A4.wMm}mm）からはみ出します。左の余白＋1枚の横×列の数＋すき間の合計が、${Number(right.toFixed(2))}mmになっています。`);
  }
  if (bottom > A4.hMm + 0.001) {
    errors.push(`縦がA4（${A4.hMm}mm）からはみ出します。上の余白＋1枚の縦×段の数＋すき間の合計が、${Number(bottom.toFixed(2))}mmになっています。`);
  }
  return errors.length ? { sheet: null, errors } : { sheet, errors: [] };
}

export function unitText(unitGrams: number, isBag: boolean): string {
  return isBag ? `1袋（${unitGrams}g）当たり` : "100g当たり";
}
