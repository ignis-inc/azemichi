// A4のラベル用紙（10面・18面・その他）のラベルと「計算の控え」を、1つのPDFにする。すべてブラウザの中だけで作る。

import { kcalFormula, nutrientsOf, type Ingredient, type LabelValues, type Nutrients } from "./eiyoLabelData";
import { downloadPng } from "../kome-label/komeLabelOutput";
import { labelRows, loadLabelFont, renderLabel, type Sheet } from "./eiyoLabelRender";

export type LabelJob = {
  ingredients: Ingredient[];
  isMix: boolean;
  finishedGrams: number;
  unitGrams: number;
  unit: string;
  per100: Nutrients;
  label: LabelValues;
  offsetX: number;
  offsetY: number;
  sheet: Sheet;
  pt: number; // ラベルの文字の大きさ（ポイント）
  fileName: string;
};

const mm = (v: number) => (v * 72) / 25.4;
const num = (v: number) => String(Number(v.toPrecision(6)));

export async function downloadLabelPdf(job: LabelJob): Promise<void> {
  await loadLabelFont();
  const canvas = document.createElement("canvas");
  const sheet = job.sheet;
  renderLabel(canvas, sheet, job.pt, job.unit, job.label, 600);

  const mod = await import("pdfmake/build/pdfmake");
  const pdfMake = mod.default ?? mod;
  const fontUrl = `${window.location.origin}/fonts/NotoSansJP.ttf`;
  // フォント以外の外部読み込みはさせない
  pdfMake.setUrlAccessPolicy((url: string) => url === fontUrl);
  pdfMake.setFonts({ NotoSansJP: { normal: fontUrl, bold: fontUrl, italics: fontUrl, bolditalics: fontUrl } });

  const labels = Array.from({ length: sheet.rows * sheet.cols }, (_, k) => ({
    image: "label",
    width: mm(sheet.wMm),
    absolutePosition: {
      x: mm(sheet.leftMm + job.offsetX + (k % sheet.cols) * (sheet.wMm + sheet.gapXMm)),
      y: mm(sheet.topMm + job.offsetY + Math.floor(k / sheet.cols) * (sheet.hMm + sheet.gapYMm)),
    },
  }));

  await pdfMake
    .createPdf({
      pageSize: "A4",
      pageMargins: [42, 42, 42, 42],
      defaultStyle: { font: "NotoSansJP", fontSize: 10, lineHeight: 1.25 },
      info: { title: "栄養成分表示ラベル（あぜみち）" },
      images: { label: canvas.toDataURL("image/png") },
      content: [...labels, { stack: recordContent(job), pageBreak: "before" }],
    })
    .download(job.fileName);
}

// ラベル1枚分の画像（PNG）。らくちんプリントなど、画像を貼り込めるソフトで使う。
// お米のラベルの「コンビニのシール紙向けの画像」と同じ作り方で、印刷してもぼやけないよう350dpiにする
export const PNG_DPI = 350;

export async function downloadLabelPng(
  job: Pick<LabelJob, "sheet" | "pt" | "unit" | "label" | "fileName">,
): Promise<void> {
  await loadLabelFont();
  const canvas = document.createElement("canvas");
  renderLabel(canvas, job.sheet, job.pt, job.unit, job.label, PNG_DPI);
  await downloadPng(canvas, job.fileName, PNG_DPI);
}

// 画像のファイル名に使う、食品の短い名前（成分表の名前から ＜＞（）［］ の分類を除いた、最初の言葉）。
// 材料を合わせて作るときは、いちばん重い材料の名前に「など」を付ける
export function shortFoodName(ingredients: Ingredient[], isMix: boolean): string {
  const heaviest = ingredients.reduce((a, x) => (x.grams > a.grams ? x : a), ingredients[0]);
  const first =
    heaviest.food.name
      .replace(/＜[^＞]*＞|（[^）]*）|［[^］]*］/g, " ")
      .trim()
      .split(/\s+/)[0] || heaviest.food.name;
  // ファイル名に使えない記号は除く
  const safe = first.replace(/[\\/:*?"<>|]/g, "");
  return isMix ? `${safe}など` : safe;
}

// 控えの表の線。Edge などはPDFを四角く区切って表示するため、黒い線だと区切りの位置で線が薄くなり、
// 縦に並んで「縦線」のように見える。細い灰色の線にして目立たなくする。
const TABLE_LAYOUT = {
  hLineWidth: () => 0.5,
  vLineWidth: () => 0.5,
  hLineColor: () => "#b5b5b5",
  vLineColor: () => "#b5b5b5",
};

// 2ページ目：計算の控え。電卓で同じ数字を出せるように、式をそのまま書く
function recordContent(job: LabelJob) {
  const { ingredients, finishedGrams, unitGrams, per100, label } = job;
  const d = new Date();
  const heading = (text: string) => ({ text, fontSize: 12, margin: [0, 12, 0, 4] });
  const formula = (text: string) => ({ text, fontSize: 9, margin: [0, 0, 0, 4] });
  const values = ingredients.map((x) => ({ ...x, n: nutrientsOf(x.food)! }));
  const sum = (key: keyof Nutrients) =>
    `(${values.map((x) => `${num(x.n[key])}×${x.grams}`).join("＋")})÷${finishedGrams}＝${num(per100[key])}`;

  const saltOf = (n: number) => (n * 2.54) / 1000;
  const raw = [per100.kcal, per100.protein, per100.fat, per100.carb, saltOf(per100.sodium)];
  const isBag = unitGrams !== 100;
  // 干す・煮る前の合計と、出来上がりでどれだけ重さが変わったか
  const totalGrams = ingredients.reduce((a, x) => a + x.grams, 0);
  const changeRate = ((finishedGrams / totalGrams) * 100).toFixed(1);

  return [
    { text: "栄養成分表示　計算の控え", fontSize: 16 },
    { text: "この控えは表示値の根拠資料として保管してください", fontSize: 11, margin: [0, 4, 0, 6] },
    `作成日：${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`,
    `作り方：${job.isMix ? "材料から計算する（合わせる・干す・煮るなど）" : "1つの食品をそのまま売る"}`,
    `表示の単位：${job.unit}`,

    heading("1. 使った食品と重さ"),
    {
      layout: TABLE_LAYOUT,
      table: {
        headerRows: 1,
        widths: ["auto", "*", "auto"],
        body: [["食品番号", "食品名（成分表）", "重さ"], ...ingredients.map((x) => [x.food.id, x.food.name, `${x.grams}g`])],
      },
    },
    ...(job.isMix ? [{ text: `材料の重さの合計（干す・煮る前）：${num(totalGrams)}g`, margin: [0, 4, 0, 0] }] : []),
    { text: `出来上がりの重さ：${finishedGrams}g`, margin: [0, job.isMix ? 0 : 4, 0, 0] },
    ...(job.isMix ? [`重量の変化率（出来上がり÷材料の合計）：${changeRate}%`] : []),
    ...(job.isMix ? [] : ["（1つの食品をそのまま売るため、100gとして計算）"]),

    heading("2. 食品100gあたりの熱量"),
    formula("式：たんぱく質×4＋脂質×9＋炭水化物×4"),
    ...values.map((x) => `${x.food.name}：${kcalFormula(x.food)}＝${num(x.n.kcal)}kcal`),
    ...(ingredients.some((x) => x.food.half) ? ["きのこ類・藻類・こんにゃく・きくいもは、合計に0.5をかける決まりです。"] : []),

    heading("3. 出来上がり100gあたり"),
    formula("式：成分表の値×重さの合計÷出来上がりの重さ"),
    `熱量：${sum("kcal")}kcal`,
    `たんぱく質：${sum("protein")}g`,
    `脂質：${sum("fat")}g`,
    `炭水化物：${sum("carb")}g`,
    `ナトリウム：${sum("sodium")}mg`,
    `食塩相当量：${num(per100.sodium)}×2.54÷1000＝${num(saltOf(per100.sodium))}g`,

    heading("4. 丸める前の値と表示値"),
    {
      layout: TABLE_LAYOUT,
      table: {
        headerRows: 1,
        widths: ["*", ...(isBag ? ["auto"] : []), "auto", "auto"],
        body: [
          ["", "100g当たり（丸める前）", ...(isBag ? [`${job.unit}（丸める前）`] : []), "表示値"],
          ...labelRows(label).map(([name, shown], k) => [
            name,
            num(raw[k]),
            ...(isBag ? [num((raw[k] * unitGrams) / 100)] : []),
            shown,
          ]),
        ],
      },
    },
    {
      text: "100g当たりで、熱量5kcal未満、たんぱく質・脂質・炭水化物0.5g未満、ナトリウム5mg未満のときは「0」と表示しています。",
      fontSize: 9,
      margin: [0, 4, 0, 10],
    },
    "出典：日本食品標準成分表（八訂）増補2023年から引用",
    "計算方法：消費者庁「食品表示基準について」別添 栄養成分等の分析方法等（修正アトウォーター法）",
  ];
}
