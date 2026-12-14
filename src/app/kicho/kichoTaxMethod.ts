// 記帳ツールの「消費税の申告方法」の設定（選択肢・保存・読み込み）。ブラウザ側だけで使う。

import { getSupabaseBrowser } from "../lib/supabaseBrowser";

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
