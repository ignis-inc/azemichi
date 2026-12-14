// 記帳ツールの消費税まわり（税率の選択肢・候補・税率ごとの集計）。
// 画面と決算書PDF（サーバー側）の両方で使う。金額はすべて税込の整数（円）で扱う。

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

// CSVの「税率」の列を読む。表計算ソフトで直されて「10」や全角になっていても読めるようにし、
// 列が無い・空・読めない値は「未入力」にする
export function parseTaxLabel(text: string | undefined): TaxChoice {
  const t = (text ?? "").normalize("NFKC").trim();
  return TAX_CHOICES.find((o) => o.label === t || (o.value !== "" && o.label === `${t}%`))?.value ?? "";
}

// ふつう消費税がかからない支出の品目（候補を「消費税なし」にする）
const NO_TAX_CATEGORIES = new Set(["雇人費", "租税公課", "利子割引料", "農業共済掛金"]);

// 中身によって税率が変わる品目に添える案内（候補は10%のまま）
export const TAX_CATEGORY_NOTES: Record<string, string> = {
  "小作料・賃借料": "土地の地代（小作料）は「消費税なし」です。農機具などを借りた料金は10%です。",
  "土地改良費": "土地改良区に払う賦課金は「消費税なし」のことがあります。領収書や土地改良区の案内でご確認ください。",
};

// 飲食料品の税率が1%になる最初の日
const REDUCED_RATE_START = "2027-04-01";

// 新しく記録するときに選んでおく「候補」。本人が変えられる前提で、以前の記録には使わない
export function suggestTaxRate(type: "income" | "expense", date: string, category: string): TaxRate {
  if (type === "expense") return NO_TAX_CATEGORIES.has(category) ? "none" : "10";
  return date >= REDUCED_RATE_START ? "1" : "8";
}

// 税込の合計額に含まれる消費税額の目安（円未満切り捨て）
export function includedTax(total: number, choice: TaxChoice): number {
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
