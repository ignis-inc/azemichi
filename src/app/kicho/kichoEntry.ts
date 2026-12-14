import type { TaxRate } from "./kichoTax";

export type EntryType = "income" | "expense";

export type Entry = {
  id: string;
  date: string;
  type: EntryType;
  category: string;
  amount: number; // 税込・円（整数）
  memo: string;
  // 以下は簡易課税・本則課税の人だけが入力する項目。以前の記録には無い
  taxRate?: TaxRate; // 無ければ「未入力」
  partner?: string;
};

// 新しく記録するとき・直すときに共通の入力チェック
export function validateEntryInput(input: { date: string; category: string; amount: string }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!input.date) e.date = "日付を入力してください";
  if (!input.category) e.category = "品目を選択してください";
  const amountNum = Number(input.amount);
  if (!input.amount || !Number.isFinite(amountNum) || amountNum <= 0) {
    e.amount = "金額を正しく入力してください";
  } else if (!Number.isInteger(amountNum)) {
    e.amount = "金額は円単位の整数で入力してください";
  }
  return e;
}
