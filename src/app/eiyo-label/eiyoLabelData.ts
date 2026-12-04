// 「栄養成分表示ラベルづくり」の計算。
// 熱量の式は、消費者庁「食品表示基準について」別添 栄養成分等の分析方法等「35 熱量（１）修正アトウォーター法」、
// 丸め方と「0」の決まりは「栄養成分表示のためのガイドライン 第6版」（26・32・45〜47ページ）に合わせている。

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
};

export const EMPTY: Inputs = {
  mode: "", singleId: "", items: [], finished: "", unit: "100", bagGrams: "", offsetX: "0", offsetY: "0",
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

export function unitText(unitGrams: number, isBag: boolean): string {
  return isBag ? `1袋（${unitGrams}g）当たり` : "100g当たり";
}
