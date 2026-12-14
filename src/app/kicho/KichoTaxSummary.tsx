import { summarizeByTax, taxLabel } from "./kichoTax";

type SummaryEntry = { date: string; type: "income" | "expense"; amount: number; taxRate?: unknown };

const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;
const thClass = "p-2 border border-green-100 text-sm";
const tdNumClass = "p-2 border border-green-100 text-sm text-right whitespace-nowrap";

function TaxTable({ title, entries }: { title: string; entries: SummaryEntry[] }) {
  const rows = summarizeByTax(entries);
  const taxTotal = rows.reduce((sum, r) => sum + r.tax, 0);
  return (
    <div className="overflow-x-auto mt-3">
      <table className="w-full text-left border-collapse">
        <caption className="text-left text-base font-bold text-gray-700 mb-1">{title}</caption>
        <thead>
          <tr className="bg-green-50">
            <th scope="col" className={thClass}>税率</th>
            <th scope="col" className={`${thClass} text-right`}>件数</th>
            <th scope="col" className={`${thClass} text-right`}>合計（税込）</th>
            <th scope="col" className={`${thClass} text-right`}>消費税額（目安）</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const missing = r.choice === "" && r.count > 0;
            return (
              <tr key={r.choice} className={missing ? "bg-yellow-50 font-bold text-yellow-900" : ""}>
                <th scope="row" className={`${thClass} whitespace-nowrap ${missing ? "" : "font-normal"}`}>{taxLabel(r.choice)}</th>
                <td className={tdNumClass}>{r.count}件</td>
                <td className={tdNumClass}>{yen(r.total)}</td>
                <td className={tdNumClass}>{r.choice === "" || r.choice === "none" ? "－" : yen(r.tax)}</td>
              </tr>
            );
          })}
          <tr className="font-bold">
            <th scope="row" className={thClass}>合計</th>
            <td className={tdNumClass}>{entries.length}件</td>
            <td className={tdNumClass}>{yen(rows.reduce((sum, r) => sum + r.total, 0))}</td>
            <td className={tdNumClass}>{yen(taxTotal)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// 年ごと・税率ごとの合計（簡易課税・本則課税の人だけに表示する）
export default function KichoTaxSummary({ entries, years }: { entries: SummaryEntry[]; years: string[] }) {
  return (
    <div className="mt-6">
      <h3 className="text-lg font-bold text-gray-700 mb-2">税率ごとの合計（年ごと）</h3>
      <p className="text-sm text-gray-600 leading-relaxed mb-3">
        消費税額は、税込の合計から計算した目安です。実際に納める金額とは異なります。
      </p>
      {years.length === 0 && <p className="text-base text-gray-500">まだ記録がありません</p>}
      {years.map((year, i) => {
        const ofYear = entries.filter((e) => e.date.slice(0, 4) === year);
        const missing = summarizeByTax(ofYear).find((r) => r.choice === "")!;
        return (
          <details key={year} open={i === 0} className="border-2 border-green-100 rounded-xl px-4 py-3 mb-3">
            <summary className="cursor-pointer text-base font-bold text-green-800">
              {year}年
              {missing.count > 0 && (
                <span className="ml-2 text-sm text-yellow-900 bg-yellow-100 rounded px-2 py-0.5">
                  税率が未入力：{missing.count}件・{yen(missing.total)}
                </span>
              )}
            </summary>
            {missing.count > 0 && (
              <p className="text-sm text-yellow-900 leading-relaxed mt-2">
                未入力の記録は、消費税額の目安に入っていません。下の「記録一覧」の「直す」から税率を選べます。
              </p>
            )}
            <TaxTable title="収入" entries={ofYear.filter((e) => e.type === "income")} />
            <TaxTable title="支出" entries={ofYear.filter((e) => e.type === "expense")} />
          </details>
        );
      })}
    </div>
  );
}
