// 記帳ツールの消費税まわり（申告方法の設定・税率の選択肢・税率ごとの集計）。
// 金額はすべて税込の整数（円）で扱う。

import { getSupabaseBrowser } from "../lib/supabaseBrowser";

// ---- 消費税の申告方法 ----

export type TaxMethod = "exempt" | "simplified" | "standard" | "unknown";

export const DEFAULT_TAX_METHOD: TaxMethod = "exempt";

export const TAX_METHOD_OPTIONS: { value: TaxMethod; label: string }[] = [
  { value: "exempt", label: "納めていない（免税）" },
  { value: "simplified", label: "簡易課税" },
  { value: "standard", label: "本則課税（一般課税）" },
  { value: "unknown", label: "分からない" },
];

function toTaxMethod(v: unknown): TaxMethod {
  return TAX_METHOD_OPTIONS.find((o) => o.value === v)?.value ?? DEFAULT_TAX_METHOD;
}

// 税率・取引先の欄や税率ごとの合計を表示するのは、消費税を申告している人だけ
export function usesTaxFields(method: TaxMethod): boolean {
  return method === "simplified" || method === "standard";
}

// 無料版：この端末のブラウザだけに保存する
const METHOD_STORAGE_KEY = "azemichi-kicho-tax-method-v1";

export function loadLocalTaxMethod(): TaxMethod {
  try {
    return toTaxMethod(localStorage.getItem(METHOD_STORAGE_KEY));
  } catch {
    return DEFAULT_TAX_METHOD;
  }
}

export function saveLocalTaxMethod(method: TaxMethod) {
  localStorage.setItem(METHOD_STORAGE_KEY, method);
}

// ログイン版：本人のアカウント情報（user_metadata）に保存する。テーブルの追加・変更は不要。
const METHOD_METADATA_KEY = "kicho_tax_method";

export async function loadCloudTaxMethod(): Promise<TaxMethod> {
  const { data, error } = await getSupabaseBrowser().auth.getUser();
  if (error) throw error;
  return toTaxMethod(data.user.user_metadata?.[METHOD_METADATA_KEY]);
}

export async function saveCloudTaxMethod(method: TaxMethod): Promise<void> {
  const { error } = await getSupabaseBrowser().auth.updateUser({ data: { [METHOD_METADATA_KEY]: method } });
  if (error) throw error;
}

// ---- 税率 ----

export type TaxRate = "10" | "8" | "1" | "none";
// 画面での選択値。"" は「未入力」（記録には項目自体を持たせない）
export type TaxChoice = TaxRate | "";

export const TAX_CHOICES: { value: TaxChoice; label: string }[] = [
  { value: "10", label: "10%" },
  { value: "8", label: "8%" },
  { value: "1", label: "1%" },
  { value: "none", label: "消費税なし" },
  { value: "", label: "未入力" },
];

// 保存済みの値を選択値に直す。項目が無い以前の記録や、想定外の値は「未入力」になる
export function toTaxChoice(v: unknown): TaxChoice {
  return TAX_CHOICES.find((o) => o.value === v)?.value ?? "";
}

export function taxLabel(v: unknown): string {
  const choice = toTaxChoice(v);
  return TAX_CHOICES.find((o) => o.value === choice)!.label;
}

// 飲食料品の税率が1%になる最初の日
const REDUCED_RATE_START = "2027-04-01";

// 新しく記録するときに選んでおく「候補」。本人が変えられる前提で、以前の記録には使わない
export function suggestTaxRate(type: "income" | "expense", date: string): TaxRate {
  if (type === "expense") return "10";
  return date >= REDUCED_RATE_START ? "1" : "8";
}

// 税込の合計額に含まれる消費税額の目安（円未満切り捨て）
function includedTax(total: number, choice: TaxChoice): number {
  if (choice === "" || choice === "none") return 0;
  const rate = Number(choice);
  return Math.floor((total * rate) / (100 + rate));
}

// ---- 税率ごとの集計 ----

export type TaxRow = { choice: TaxChoice; count: number; total: number; tax: number };

export function summarizeByTax(entries: { amount: number; taxRate?: unknown }[]): TaxRow[] {
  return TAX_CHOICES.map(({ value }) => {
    const matched = entries.filter((e) => toTaxChoice(e.taxRate) === value);
    const total = matched.reduce((sum, e) => sum + e.amount, 0);
    return { choice: value, count: matched.length, total, tax: includedTax(total, value) };
  });
}
