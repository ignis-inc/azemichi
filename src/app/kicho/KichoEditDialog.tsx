"use client";

import { useEffect, useRef, useState } from "react";
import { TAX_CHOICES, toTaxChoice, type TaxChoice } from "./kichoTax";
import { validateEntryInput, type Entry } from "./kichoEntry";

// 記録を1件直すための画面。保存に失敗したときは閉じずにエラーを出す（入力し直しを防ぐ）。
export default function KichoEditDialog({
  entry,
  categories,
  showTax,
  onSave,
  onClose,
}: {
  entry: Entry;
  categories: string[];
  showTax: boolean;
  onSave: (next: Entry) => Promise<void>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(entry.date);
  const [category, setCategory] = useState(entry.category);
  const [amount, setAmount] = useState(String(entry.amount));
  const [memo, setMemo] = useState(entry.memo ?? "");
  const [tax, setTax] = useState<TaxChoice>(toTaxChoice(entry.taxRate));
  const [partner, setPartner] = useState(entry.partner ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // 読み込んだファイルなどで一覧に無い品目が入っていても、そのまま残せるようにする
  const options = categories.includes(entry.category) ? categories : [entry.category, ...categories];

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validateEntryInput({ date, category, amount });
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    const next: Entry = { ...entry, date, category, amount: Number(amount), memo: memo.trim() };
    // 欄を表示していない人の記録では、税率・取引先に触れない
    if (showTax) {
      if (tax) next.taxRate = tax;
      else delete next.taxRate;
      if (partner.trim()) next.partner = partner.trim();
      else delete next.partner;
    }
    setBusy(true);
    try {
      await onSave(next);
      dialogRef.current?.close();
    } catch (err) {
      console.error(err);
      setErrors({ save: "保存できませんでした。通信環境をご確認のうえ、もう一度お試しください。" });
      setBusy(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border-2 border-green-200 bg-white px-4 py-3 text-lg focus:border-green-500 transition-colors";
  const labelClass = "block text-base font-bold text-gray-700 mb-1";

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="kicho-edit-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl backdrop:bg-black/50"
    >
      <h2 id="kicho-edit-title" className="text-xl font-bold text-green-800 mb-5 pb-2 border-b-2 border-green-200">
        記録を直す（{entry.type === "income" ? "収入" : "支出"}）
      </h2>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <label className={labelClass} htmlFor="kicho-edit-date">日付<span className="req">必須</span></label>
          <input id="kicho-edit-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          {errors.date && <p role="alert" className="text-red-600 text-base mt-2">{errors.date}</p>}
        </div>

        <div>
          <label className={labelClass} htmlFor="kicho-edit-category">品目<span className="req">必須</span></label>
          <select id="kicho-edit-category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            {options.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          {errors.category && <p role="alert" className="text-red-600 text-base mt-2">{errors.category}</p>}
        </div>

        <div>
          <label className={labelClass} htmlFor="kicho-edit-amount">金額（税込で入力）<span className="req">必須</span></label>
          <div className="flex items-center gap-3">
            <input id="kicho-edit-amount" type="number" min="0" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} flex-1 min-w-0`} />
            <span className="text-lg text-gray-600 whitespace-nowrap">円</span>
          </div>
          {errors.amount && <p role="alert" className="text-red-600 text-base mt-2">{errors.amount}</p>}
        </div>

        {showTax && (
          <>
            <div>
              <label className={labelClass} htmlFor="kicho-edit-tax">消費税の税率</label>
              <select id="kicho-edit-tax" value={tax} onChange={(e) => setTax(toTaxChoice(e.target.value))} className={inputClass}>
                {TAX_CHOICES.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="kicho-edit-partner">取引先</label>
              <input id="kicho-edit-partner" type="text" value={partner} onChange={(e) => setPartner(e.target.value)} className={inputClass} />
            </div>
          </>
        )}

        <div>
          <label className={labelClass} htmlFor="kicho-edit-memo">メモ</label>
          <input id="kicho-edit-memo" type="text" value={memo} onChange={(e) => setMemo(e.target.value)} className={inputClass} />
        </div>

        {errors.save && <p role="alert" className="text-red-600 text-base">{errors.save}</p>}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            disabled={busy}
            className="flex-1 bg-white border-2 border-green-500 text-green-700 hover:bg-green-50 text-lg font-bold py-3 rounded-2xl transition-colors"
          >
            やめる
          </button>
          <button
            type="submit"
            disabled={busy}
            className="flex-1 bg-green-600 hover:bg-green-700 active:bg-green-800 disabled:bg-green-300 text-white text-lg font-bold py-3 rounded-2xl shadow-md transition-colors"
          >
            {busy ? "保存中…" : "保存する"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
