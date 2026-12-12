"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DocNav from "../components/DocNav";
import { trackEvent } from "../lib/analytics";
import {
  DATA_URL,
  EMPTY,
  STORAGE_KEY,
  calcLabel,
  loadInputs,
  nutrientsOf,
  parseCustomSheet,
  parseFoods,
  parseGrams,
  saveInputs,
  unitText,
  type CustomSheet,
  type Food,
  type Ingredient,
  type Inputs,
  type SheetChoice,
} from "./eiyoLabelData";
import { MIN_PT, SHEETS, fitLabelPt, labelRows, loadLabelFont, renderLabel } from "./eiyoLabelRender";
import { buildIndex, searchFoods, type SearchIndex } from "./eiyoLabelSearch";

const MEXT_URL = "https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html";
const CAA_URL =
  "https://www.caa.go.jp/policies/policy/food_labeling/nutrient_declearation/business/assets/food_labeling_cms206_261001_01.pdf";
const MAX_RESULTS = 30;

const inputClass =
  "w-full rounded-lg border-2 border-green-200 bg-white px-4 py-3 text-lg focus:border-green-500 transition-colors";
const labelClass = "block text-base font-bold text-gray-700 mb-1";
const noteClass = "text-sm text-gray-600 leading-relaxed mt-2";
const linkClass = "text-green-700 underline underline-offset-2 hover:text-green-800 break-words";

// ---- 小さな部品（見た目は「お米のラベルづくり」にそろえている） ----

function Section({ step, title, children }: { step: number; title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl shadow-sm border border-green-100 p-6 mb-6" aria-labelledby={`el-step-${step}`}>
      <p className="text-sm font-bold text-green-700">段階{step}</p>
      <h2 id={`el-step-${step}`} className="text-xl font-bold text-green-800 mb-5 pb-2 border-b-2 border-green-200">
        {title}
      </h2>
      <div className="space-y-6">{children}</div>
    </section>
  );
}

function Choice<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: { value: T; label: string; note?: string }[];
  value: string;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className={labelClass}>
        {legend}
        <span className="req">必須</span>
      </legend>
      <div className="space-y-2 mt-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex items-start gap-3 cursor-pointer bg-green-50 rounded-lg px-4 py-3 border-2 border-green-100 hover:border-green-400 transition-colors"
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="w-5 h-5 mt-0.5 accent-green-600 shrink-0"
            />
            <span className="text-base text-gray-800">
              {o.label}
              {o.note && <span className="block text-sm text-gray-600 mt-0.5">{o.note}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function GramInput({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const bad = value.trim() !== "" && parseGrams(value) === null;
  return (
    <div>
      <label className={labelClass} htmlFor={id}>{label}</label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={bad}
          aria-describedby={bad ? `${id}-error` : undefined}
          className={inputClass}
        />
        <span className="text-lg text-gray-700">g</span>
      </div>
      {bad && (
        <p id={`${id}-error`} className="text-sm text-red-700 font-bold mt-1">
          0より大きい数字で入力してください（例：500）
        </p>
      )}
    </div>
  );
}

function FoodSearch({ index, onPick }: { index: SearchIndex; onPick: (food: Food) => void }) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchFoods(index, query), [index, query]);
  return (
    <div>
      <label className={labelClass} htmlFor="el-search">食品の名前でさがす</label>
      <input
        id="el-search"
        type="search"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="例：切り干し大根、いちご、砂糖"
        className={inputClass}
      />
      {query.trim() && (
        <>
          <p role="status" className="text-sm text-gray-600 mt-2">
            {results.length === 0
              ? "見つかりませんでした。短い言葉や、ひらがなでもさがしてみてください。"
              : `${results.length}件見つかりました。使う食品を選んでください。${results.length > MAX_RESULTS ? `（はじめの${MAX_RESULTS}件を表示。言葉を足すとしぼれます。例：だいこん 乾）` : ""}`}
          </p>
          {results.length > 0 && (
            <ul className="mt-2 max-h-80 overflow-y-auto rounded-lg border-2 border-green-100 divide-y divide-green-100">
              {results.slice(0, MAX_RESULTS).map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onPick(f);
                      setQuery("");
                    }}
                    className="w-full text-left px-4 py-3 text-base text-gray-800 bg-white hover:bg-green-50 -outline-offset-2 transition-colors"
                  >
                    {f.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

const CUSTOM_FIELDS: { key: keyof CustomSheet; label: string; unit: string }[] = [
  { key: "wMm", label: "1枚の横", unit: "mm" },
  { key: "hMm", label: "1枚の縦", unit: "mm" },
  { key: "cols", label: "列の数（横に並ぶ枚数）", unit: "列" },
  { key: "rows", label: "段の数（縦に並ぶ枚数）", unit: "段" },
  { key: "topMm", label: "用紙の上の余白", unit: "mm" },
  { key: "leftMm", label: "用紙の左の余白", unit: "mm" },
  { key: "gapXMm", label: "ラベル同士の横のすき間", unit: "mm" },
  { key: "gapYMm", label: "ラベル同士の縦のすき間", unit: "mm" },
];

function CustomSheetInputs({
  value,
  errors,
  onChange,
}: {
  value: CustomSheet;
  errors: string[];
  onChange: (v: CustomSheet) => void;
}) {
  // まだ何も入れていないうちは、注意を出さない
  const blank = [value.wMm, value.hMm, value.cols, value.rows].every((v) => v.trim() === "");
  return (
    <div className="rounded-lg border-2 border-green-100 px-4 py-4">
      <p className="text-base text-gray-700 leading-relaxed">
        お使いのラベル用紙のパッケージや、メーカーのホームページに書かれている寸法を入れてください
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
        {CUSTOM_FIELDS.map((f) => (
          <div key={f.key}>
            <label className="block text-sm font-bold text-gray-700 mb-1" htmlFor={`el-custom-${f.key}`}>
              {f.label}
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`el-custom-${f.key}`}
                type="text"
                inputMode="decimal"
                value={value[f.key]}
                onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
                className={inputClass}
              />
              <span className="text-base text-gray-700 shrink-0">{f.unit}</span>
            </div>
          </div>
        ))}
      </div>
      <p className={noteClass}>余白やすき間がないときは、0を入れてください。</p>
      {errors.length > 0 && !blank && (
        <div role="alert" className="rounded-lg bg-red-50 border-2 border-red-300 px-4 py-3 mt-3 text-red-900">
          <p className="text-base font-bold">寸法を確かめてください。</p>
          <ul className="list-disc pl-5 mt-1 text-sm space-y-1">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function toMm(v: string): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(-10, Math.min(10, n)) : 0;
}

// ---- 本体 ----

export default function EiyoLabelApp() {
  const [inputs, setInputs] = useState<Inputs>(loadInputs);
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  // 作成中のもの（"pdf" か "png"）。何も作っていないときは空
  const [busy, setBusy] = useState<"" | "pdf" | "png">("");
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    saveInputs(inputs);
  }, [inputs]);

  useEffect(() => {
    fetch(DATA_URL)
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((file) => setFoods(parseFoods(file)))
      .catch(() => setLoadError(true));
  }, []);

  const index = useMemo(() => buildIndex(foods ?? []), [foods]);
  const byId = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods]);

  const i = inputs;
  const set = (patch: Partial<Inputs>) => setInputs((prev) => ({ ...prev, ...patch }));
  const isMix = i.mode === "mix";
  const isBag = i.unit === "bag";

  // 入力から計算の材料をそろえる。足りないものは missing に入れる
  const state = useMemo(() => {
    const missing: string[] = [];
    const ingredients: Ingredient[] = [];
    if (!i.mode) missing.push("段階2：作り方");
    if (i.mode === "single") {
      const food = byId.get(i.singleId);
      if (food) ingredients.push({ food, grams: 100 });
      else missing.push("段階3：食品");
    }
    if (i.mode === "mix") {
      if (!i.items.length) missing.push("段階3：食品");
      for (const it of i.items) {
        const food = byId.get(it.id);
        const grams = parseGrams(it.grams);
        if (food && grams !== null) ingredients.push({ food, grams });
        else missing.push(`段階4：${food?.name ?? "材料"}の重さ`);
      }
    }
    const finishedGrams = i.mode === "mix" ? parseGrams(i.finished) : 100;
    if (finishedGrams === null) missing.push("段階4：出来上がりの重さ");
    const unitGrams = i.unit === "bag" ? parseGrams(i.bagGrams) : 100;
    if (unitGrams === null) missing.push("段階5：1袋の重さ");
    if (missing.length || finishedGrams === null || unitGrams === null) return { missing, job: null, error: "" };
    const result = calcLabel(ingredients, finishedGrams, unitGrams);
    if (!result.ok) return { missing, job: null, error: result.error };
    return {
      missing,
      error: "",
      job: {
        ingredients,
        isMix: i.mode === "mix",
        finishedGrams,
        unitGrams,
        unit: unitText(unitGrams, i.unit === "bag"),
        per100: result.per100,
        label: result.label,
      },
    };
  }, [i, byId]);
  const job = state.job;

  // 用紙と、ラベルに入る文字の大きさ
  const custom = useMemo(() => parseCustomSheet(i.custom), [i.custom]);
  const sheet = i.sheet === "custom" ? custom.sheet : SHEETS[i.sheet];
  const pt = job && sheet ? fitLabelPt(sheet, job.unit, job.label) : null;
  const sheetCount = sheet ? sheet.cols * sheet.rows : null;

  const totalGrams = i.items.reduce((a, it) => a + (parseGrams(it.grams) ?? 0), 0);
  const allWeighed = i.items.length > 0 && i.items.every((it) => parseGrams(it.grams) !== null);
  const finishedGrams = parseGrams(i.finished);
  const tooHeavy = isMix && allWeighed && finishedGrams !== null && finishedGrams > totalGrams;

  useEffect(() => {
    if (!job || !sheet || pt === null) return;
    let cancelled = false;
    loadLabelFont().then(() => {
      if (!cancelled && previewRef.current) renderLabel(previewRef.current, sheet, pt, job.unit, job.label, 250);
    });
    return () => {
      cancelled = true;
    };
  }, [job, sheet, pt]);

  function pick(food: Food) {
    if (!isMix) set({ singleId: food.id });
    else if (!i.items.some((it) => it.id === food.id)) set({ items: [...i.items, { id: food.id, grams: "" }] });
  }

  function reset() {
    if (!window.confirm("入力した内容をすべて消して、最初の状態に戻します。よろしいですか？")) return;
    setInputs(EMPTY);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 消せなくても画面の入力は空になる
    }
  }

  async function handlePdf() {
    if (!job || !sheet || pt === null) return;
    setBusy("pdf");
    try {
      const { downloadLabelPdf } = await import("./eiyoLabelOutput");
      await downloadLabelPdf({
        ...job,
        offsetX: toMm(i.offsetX),
        offsetY: toMm(i.offsetY),
        sheet,
        pt,
        fileName: `栄養成分表示ラベル_A4_${sheet.cols * sheet.rows}面.pdf`,
      });
      trackEvent("pdf_create", "eiyoLabel");
    } catch (err) {
      console.error("PDF作成エラー:", err);
      alert("PDFの作成に失敗しました。もう一度お試しください。");
    } finally {
      setBusy("");
    }
  }

  async function handlePng() {
    if (!job || !sheet || pt === null) return;
    setBusy("png");
    try {
      const { downloadLabelPng, shortFoodName } = await import("./eiyoLabelOutput");
      const unitName = isBag ? `1袋${job.unitGrams}g` : "100g当たり";
      await downloadLabelPng({
        sheet,
        pt,
        unit: job.unit,
        label: job.label,
        fileName: `栄養成分表示_${shortFoodName(job.ingredients, job.isMix)}_${unitName}.png`,
      });
      trackEvent("pdf_create", "eiyoLabel");
    } catch (err) {
      console.error("画像作成エラー:", err);
      alert("画像の作成に失敗しました。もう一度お試しください。");
    } finally {
      setBusy("");
    }
  }

  const single = byId.get(i.singleId);
  const unmeasured = (f: Food) => nutrientsOf(f) === null;

  return (
    <div className="min-h-screen bg-green-50">
      <header className="bg-green-700 text-white py-6 px-4 text-center shadow-md">
        <h1 className="text-2xl font-bold leading-tight">栄養成分表示ラベルづくり</h1>
        <p className="mt-2 text-green-100 text-base">切り干し大根・干し椎茸・ジャムなど、加工品に貼るラベル</p>
      </header>

      <div className="max-w-2xl mx-auto px-4 pt-5">
        <div className="bg-white border border-green-100 rounded-xl px-5 py-4">
          <p className="text-base text-gray-600 leading-relaxed">
            材料と重さを入れるだけで、栄養成分表示を計算してラベルにできます。無料で、ログインもいりません。入力した内容は、この端末のブラウザの中だけで使い、どこにも送りません。
          </p>
          <p className="mt-3 text-sm text-gray-500 leading-relaxed">
            出典：
            <a href={MEXT_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
              日本食品標準成分表（八訂）増補2023年
            </a>
            から引用
            <br />
            表示のルール：
            <a href={CAA_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
              消費者庁「栄養成分表示のためのガイドライン 第6版」
            </a>
          </p>
        </div>

        <section className="border-4 border-red-300 bg-red-50 rounded-xl px-5 py-5 mt-4" aria-labelledby="el-step-1">
          <p className="text-sm font-bold text-red-800">段階1</p>
          <h2 id="el-step-1" className="text-xl font-bold text-red-900 mb-3">はじめに（必ずお読みください）</h2>
          <ul className="space-y-3 text-base font-bold text-red-900 leading-relaxed">
            <li className="bg-white border-2 border-red-200 rounded-lg px-4 py-3">
              このツールで出る数値は、成分表からの計算による推定値です。
            </li>
            <li className="bg-white border-2 border-red-200 rounded-lg px-4 py-3">
              表示義務があるか、省略できるかは、販売する場所や事業規模で変わるため、保健所に確認してください。
            </li>
            <li className="bg-white border-2 border-red-200 rounded-lg px-4 py-3">
              「食物繊維たっぷり」「減塩」「低カロリー」などの強調表示をする商品には、推定値は使えません。
            </li>
          </ul>
        </section>
      </div>

      <DocNav current="/eiyo-label" />

      <main className="max-w-2xl mx-auto px-4 py-6">
        <p className="text-sm text-gray-600 mb-4 leading-relaxed">入力は途中まででも、この端末に自動で保存されます。</p>

        <Section step={2} title="作り方">
          <Choice
            name="mode"
            legend="どのように作った商品ですか"
            options={[
              { value: "single", label: "1つの食品をそのまま売る（切り干し大根、干し椎茸、一味唐辛子など）" },
              { value: "mix", label: "材料から計算する（合わせる・干す・煮るなど）", note: "ジャム、漬物、干し野菜など。材料が1つでも、干す・煮るなどで重さが変わる場合はこちら" },
            ]}
            value={i.mode}
            onChange={(mode) => set({ mode })}
          />
        </Section>

        <Section step={3} title="食品を選ぶ">
          {!i.mode && <p className="text-base text-gray-700">先に、段階2で作り方を選んでください。</p>}
          {i.mode && loadError && (
            <p role="alert" className="rounded-lg bg-red-50 border-2 border-red-300 px-4 py-3 text-base text-red-900 font-bold">
              成分表を読み込めませんでした。ページを開き直してください。
            </p>
          )}
          {i.mode && !foods && !loadError && <p className="text-base text-gray-700">成分表を読み込んでいます…</p>}
          {i.mode && foods && (
            <>
              <FoodSearch index={index} onPick={pick} />
              <p className={noteClass}>
                {isMix
                  ? "使う材料を、1つずつ選んで足してください。水は選ばなくてかまいません。"
                  : "売るときの状態に近いものを選んでください。干したものは「乾」と付いたものです（例：切干しだいこん 乾）。"}
              </p>
              {!isMix && single && (
                <p role="status" className="rounded-lg bg-green-50 border-2 border-green-300 px-4 py-3 text-base text-green-900">
                  選んだ食品：<strong>{single.name}</strong>
                </p>
              )}
              {isMix && i.items.length > 0 && (
                <div>
                  <p className={labelClass}>選んだ材料</p>
                  <ul className="space-y-2">
                    {i.items.map((it) => (
                      <li key={it.id} className="flex items-center justify-between gap-3 rounded-lg bg-green-50 border-2 border-green-300 px-4 py-3">
                        <span className="text-base text-green-900">{byId.get(it.id)?.name ?? it.id}</span>
                        <button
                          type="button"
                          onClick={() => set({ items: i.items.filter((x) => x.id !== it.id) })}
                          aria-label={`${byId.get(it.id)?.name ?? it.id}を取り消す`}
                          className="text-sm text-gray-700 underline underline-offset-2 shrink-0 py-2"
                        >
                          取り消す
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(isMix ? i.items.map((it) => byId.get(it.id)) : [single]).some((f) => f && unmeasured(f)) && (
                <p role="alert" className="rounded-lg bg-red-50 border-2 border-red-300 px-4 py-3 text-base text-red-900 font-bold">
                  成分表に測定されていない値がある食品が入っているため、計算できません。ほかの食品を選んでください。
                </p>
              )}
            </>
          )}
        </Section>

        <Section step={4} title="重さを入れる">
          {!isMix && (
            <p className="text-base text-gray-700">
              {i.mode ? "1つの食品をそのまま売る場合は、入力はいりません。" : "先に、段階2で作り方を選んでください。"}
            </p>
          )}
          {isMix && !i.items.length && <p className="text-base text-gray-700">先に、段階3で材料を選んでください。</p>}
          {isMix && i.items.length > 0 && (
            <>
              <p className="text-sm text-gray-600 leading-relaxed">材料の重さは、皮や種などの食べないところを除いた重さです。</p>
              {i.items.map((it) => (
                <GramInput
                  key={it.id}
                  id={`el-g-${it.id}`}
                  label={byId.get(it.id)?.name ?? it.id}
                  value={it.grams}
                  onChange={(grams) => set({ items: i.items.map((x) => (x.id === it.id ? { ...x, grams } : x)) })}
                />
              ))}
              <div className="border-t-2 border-green-100 pt-5">
                <GramInput id="el-finished" label="出来上がりの重さ（全部）" value={i.finished} onChange={(finished) => set({ finished })} />
                <p className={noteClass}>
                  干し野菜など成分表にない加工品は、材料に生の食品を選び、干す前の重さを入れてください。ここには干したあとの重さを入れます。
                </p>
                <p className={noteClass}>
                  煮詰めたり干したりすると軽くなるので、出来上がったものを全部はかってください。びんや袋の重さは入れません。
                </p>
                {tooHeavy && (
                  <p role="alert" className="rounded-lg bg-yellow-50 border-2 border-yellow-300 px-4 py-3 mt-3 text-base text-yellow-900">
                    <strong>確認してください：</strong>
                    出来上がり（{finishedGrams}g）が、材料の合計（{Number(totalGrams.toFixed(2))}g）より重くなっています。水を加えた場合は、このままで大丈夫です。そうでなければ、重さの入れ間違いや、材料の選び忘れがないか見直してください。
                  </p>
                )}
              </div>
            </>
          )}
        </Section>

        <Section step={5} title="単位を選ぶ">
          <Choice
            name="unit"
            legend="どの量あたりで表示しますか"
            options={[
              { value: "100", label: "100g当たり" },
              { value: "bag", label: "1袋（〇g）当たり" },
            ]}
            value={i.unit}
            onChange={(unit) => set({ unit })}
          />
          {isBag && <GramInput id="el-bag" label="1袋の中身の重さ" value={i.bagGrams} onChange={(bagGrams) => set({ bagGrams })} />}
        </Section>

        <Section step={6} title="見本と保存">
          <Choice<SheetChoice>
            name="sheet"
            legend="ラベル用紙"
            options={[
              { value: "10", label: "A4 10面（1枚 86.4×50.8mm）", note: "エーワン 31283 など（お米のラベルの10面と同じ用紙）" },
              {
                value: "18",
                label: "エレコム 18面（1枚 70×42.3mm）",
                note: "品番：EDT-ECNL18S50 / EDT-ECNL18S22（エレコム「宛名表示ラベル」）",
              },
              { value: "custom", label: "その他の用紙（大きさを入力）" },
            ]}
            value={i.sheet}
            onChange={(v) => set({ sheet: v })}
          />
          {i.sheet === "custom" && (
            <CustomSheetInputs value={i.custom} errors={custom.errors} onChange={(c) => set({ custom: c })} />
          )}

          {job && sheet && pt === null ? (
            <p role="status" className="rounded-lg bg-red-50 border-2 border-red-300 px-4 py-3 text-base text-red-900 font-bold">
              この用紙の大きさでは、栄養成分表示の5項目が{MIN_PT}ポイント以上の文字で入りきりません。もっと大きいラベルの用紙を選んでください。
            </p>
          ) : job && sheet && pt !== null ? (
            <figure>
              <canvas
                ref={previewRef}
                className="w-full max-w-md mx-auto h-auto border border-gray-300 rounded bg-white"
                role="img"
                aria-label={`ラベルの見本。栄養成分表示、${job.unit}、${labelRows(job.label).map((r) => r.join(" ")).join("、")}、推定値`}
              />
              <figcaption className="text-sm text-gray-700 text-center mt-1">
                ラベル1枚分の見本（実物は{sheet.wMm}×{sheet.hMm}mm、文字は{pt}ポイント）
              </figcaption>
            </figure>
          ) : job ? (
            <p role="status" className="text-base text-gray-700">
              用紙の寸法を入れると、見本が出ます。
            </p>
          ) : !foods && !loadError ? (
            <p className="text-base text-gray-700">成分表を読み込んでいます…</p>
          ) : (
            <div role="status" className="rounded-lg bg-red-50 border-2 border-red-300 px-4 py-3 text-red-900">
              <p className="text-base font-bold">まだラベルを作れません。次を確かめてください。</p>
              <ul className="list-disc pl-5 mt-1 text-sm space-y-1">
                {[...new Set(state.missing)].map((m) => (
                  <li key={m}>{m}（未入力）</li>
                ))}
                {state.error && <li>{state.error}</li>}
              </ul>
            </div>
          )}

          <details className="rounded-lg border-2 border-green-100 px-4 py-3">
            <summary className="cursor-pointer text-base font-bold text-gray-700">印刷の位置がずれるとき（微調整）</summary>
            <p className={noteClass}>
              試しに普通紙へ印刷し、シール用紙と重ねてずれを確かめてください。マイナスの数を入れると、左・上へずれます。
            </p>
            <div className="grid grid-cols-2 gap-4 mt-3">
              <div>
                <label className="block text-sm text-gray-600" htmlFor="el-offx">右へずらす（mm）</label>
                <input id="el-offx" type="number" step="0.5" min="-10" max="10" value={i.offsetX} onChange={(e) => set({ offsetX: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-gray-600" htmlFor="el-offy">下へずらす（mm）</label>
                <input id="el-offy" type="number" step="0.5" min="-10" max="10" value={i.offsetY} onChange={(e) => set({ offsetY: e.target.value })} className={inputClass} />
              </div>
            </div>
          </details>

          <div>
            <button
              type="button"
              onClick={handlePdf}
              disabled={!job || !sheet || pt === null || busy !== ""}
              className="w-full bg-green-600 hover:bg-green-700 active:bg-green-800 disabled:bg-gray-300 disabled:text-gray-600 text-white text-xl font-bold py-5 px-6 rounded-2xl shadow-lg transition-colors"
            >
              {busy === "pdf" ? "PDF作成中…少々お待ちください" : sheetCount ? `A4 ${sheetCount}面のPDFを保存する` : "PDFを保存する"}
            </button>
            <p className={noteClass}>
              1ページ目がラベル、2ページ目が「計算の控え」です。控えは普通紙に印刷するか、PDFのまま保管してください。ラベルを印刷するときは、倍率を「100%」または「実際のサイズ」にしてください。
              {i.sheet === "10" && "用紙は、お米のラベルの10面と同じもの（エーワン 31283）が使えます。"}
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={handlePng}
              disabled={!job || !sheet || pt === null || busy !== ""}
              className="w-full border-2 border-green-600 text-green-700 hover:bg-green-50 bg-white disabled:border-gray-300 disabled:text-gray-500 disabled:bg-gray-50 text-lg font-bold py-4 px-6 rounded-2xl transition-colors"
            >
              {busy === "png" ? "画像作成中…" : "ラベル1枚分の画像（PNG）を保存する"}
            </button>
            <p className={noteClass}>
              エレコムの「らくちんプリント」など、画像を貼り込めるラベル作成ソフトで使えます。貼り込んだあと、大きさを変えすぎると文字が小さくなりすぎることがあるので、8ポイント以上になるように気をつけてください。
            </p>
          </div>
        </Section>

        <div className="text-center mb-10">
          <button
            type="button"
            onClick={reset}
            className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-base font-bold py-3 px-6 rounded-xl transition-colors"
          >
            入力をリセット
          </button>
          <p className="text-sm text-gray-500 mt-2">共用のパソコンでは、最後にリセットしてください。</p>
        </div>
      </main>
    </div>
  );
}
