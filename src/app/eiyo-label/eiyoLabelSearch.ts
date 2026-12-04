// 成分表の食品をさがす。漢字・カタカナ・ひらがなの違いをそろえてから比べる。

import type { Food } from "./eiyoLabelData";

// 漢字 → 成分表でよく使われる書き方（食品名と、さがす言葉の両方に使う）
const READINGS: [string, string][] = [
  ["切り干し", "きりぼし"], ["切干し", "きりぼし"], ["切干", "きりぼし"],
  ["大根", "だいこん"], ["人参", "にんじん"], ["玉葱", "たまねぎ"], ["玉ねぎ", "たまねぎ"], ["葱", "ねぎ"],
  ["茄子", "なす"], ["胡瓜", "きゅうり"], ["南瓜", "かぼちゃ"], ["牛蒡", "ごぼう"], ["生姜", "しょうが"],
  ["大蒜", "にんにく"], ["椎茸", "しいたけ"], ["舞茸", "まいたけ"], ["唐辛子", "とうがらし"], ["筍", "たけのこ"],
  ["竹の子", "たけのこ"], ["蓮根", "れんこん"], ["里芋", "さといも"], ["薩摩芋", "さつまいも"], ["さつま芋", "さつまいも"],
  ["じゃが芋", "じゃがいも"], ["紫蘇", "しそ"], ["大葉", "しそ"], ["蓬", "よもぎ"], ["山椒", "さんしょう"],
  ["梅", "うめ"], ["柚子", "ゆず"], ["苺", "いちご"], ["林檎", "りんご"], ["桃", "もも"], ["柿", "かき"], ["栗", "くり"],
  ["蜜柑", "みかん"], ["葡萄", "ぶどう"], ["無花果", "いちじく"], ["梨", "なし"], ["杏", "あんず"],
  ["大豆", "だいず"], ["小豆", "あずき"], ["落花生", "らっかせい"], ["胡麻", "ごま"], ["小麦", "こむぎ"], ["蕎麦", "そば"],
  ["米", "こめ"], ["胡椒", "こしょう"], ["味噌", "みそ"], ["醤油", "しょうゆ"], ["砂糖", "さとう"], ["塩", "しお"], ["蜂蜜", "はちみつ"], ["味醂", "みりん"],
];

// ふだんの呼び方 → 成分表での呼び方（さがす言葉だけに使う。そろえたあとの形で書く）
const NICKNAMES: [RegExp, string][] = [
  [/^一味(とうがらし)?$/, "とうがらし 粉"],
  [/^(干し|ほし|乾燥|かんそう)しいたけ$/, "乾しいたけ"],
  [/^(干し|ほし)だいこん$/, "きりぼしだいこん"],
  [/^(干し|ほし)いも$|^(干し|ほし)芋$/, "さつまいも 蒸しきりぼし"],
  [/^(干し|ほし)かき$/, "干しがき"],
  [/^(赤|あか)とうがらし$|^鷹の爪$|^たかのつめ$/, "とうがらし"],
  [/^しお$/, "食しお"],
  [/^みりん$/, "本みりん"],
  [/^こむぎ粉$/, "こむぎ[こむぎ粉]"],
  [/^酢$/, "食酢"],
  [/^酒$/, "清酒"],
  [/^ばたー$/, "ばたー類"],
  [/^(卵|たまご|玉子)$/, "鶏卵 全卵"],
  [/^牛乳$/, "普通牛乳"],
];

function normalize(text: string): string {
  let t = text.normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  for (const [from, to] of READINGS) t = t.replaceAll(from, to);
  return t;
}

export type SearchIndex = { food: Food; text: string; words: string[]; groups: string[] }[];

export function buildIndex(foods: Food[]): SearchIndex {
  return foods.map((food) => {
    const name = normalize(food.name);
    // 「いちごジャム」のように続けて書いた言葉でも見つかるように、すき間を詰める
    const text = name.replace(/\s/g, "");
    // （だいこん類）＜香辛料類＞［その他］などの分類は、先頭の言葉として数えない
    const words = name.replace(/\(.*?\)|<.*?>|\[.*?\]/g, " ").split(/\s+/).filter(Boolean);
    const groups = name.match(/(?<=[(<[]).+?(?=[)>\]])/g) ?? [];
    return { food, text, words, groups };
  });
}

// 並べる順番：食品名の先頭が合う → 分類の先頭が合う → 途中の言葉の先頭が合う → 言葉の途中が合う（同じなら成分表の順）
export function searchFoods(index: SearchIndex, query: string): Food[] {
  let q = normalize(query).trim();
  for (const [from, to] of NICKNAMES) q = q.replace(from, to);
  const tokens = q.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const starts = (w: string) => w.startsWith(tokens[0]);
  const rank = (x: SearchIndex[number]) => {
    if (x.words.length && (starts(x.words[0]) || starts(x.words.join("")))) return 0;
    if (x.groups.some(starts)) return 1;
    return x.words.some(starts) ? 2 : 3;
  };
  return index
    .filter((x) => tokens.every((t) => x.text.includes(t)))
    .map((x) => ({ food: x.food, r: rank(x) }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.food);
}
