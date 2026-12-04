"""文部科学省「日本食品標準成分表（八訂）増補2023年」のExcelから、
栄養成分表示ラベルづくり（/eiyo-label）で使う列だけを取り出してJSONにする。

使い方：
  1. https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html から
     「第2章（データ）」のExcelをダウンロードする
  2. python3 scripts/make-eiyo-data.py ダウンロードしたファイル.xlsx

追加のライブラリは不要（Python 3 だけで動く）。
"""

import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "data" / "eiyo-seibun-2023.json"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"

# JSONの列名と、成分表の「成分識別子」。列の位置ではなく識別子で探す。
COLUMNS = {
    "kcalTable": "ENERC_KCAL",  # 成分表の熱量。見比べるためだけに持ち、計算には使わない
    "protein": "PROT-",  # たんぱく質（「アミノ酸組成によるたんぱく質」ではない）
    "fat": "FAT-",  # 脂質（「トリアシルグリセロール当量」ではない）
    "carb": "CHOCDF-",  # 炭水化物（差引き法）
    "fiber": "FIB-",  # 食物繊維総量
    "sodium": "NA",  # ナトリウム（mg）。食塩相当量はここから計算する
    "salt": "NACL_EQ",  # 食塩相当量。ナトリウムが未測定のときだけ使う
    "alcohol": "ALC",
}

# きくいも・こんにゃく（こんにゃくゼリーは菓子なので含めない）。
# きのこ類（08）・藻類（09）とともに、熱量を0.5倍にする決まりがある。
HALF_IDS = {"02001", "02041", "02002", "02003", "02004", "02042", "02043", "02044", "02005"}
# 油や砂糖などを加えて調理したものは、加えた分まで半分になってしまうので0.5倍にしない
NOT_HALF = re.compile("油いため|天ぷら|素揚げ|甘煮|つくだ煮|味付|塩昆布")


def read_rows(path):
    with zipfile.ZipFile(path) as z:
        strings = []
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")):
            # ふりがな（rPh）は除き、本文だけをつなげる
            parts = si.findall(f"{NS}t") + si.findall(f"{NS}r/{NS}t")
            strings.append("".join(t.text or "" for t in parts))
        # 1枚目のシートが「表全体」
        sheet = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
    for row in sheet.iter(f"{NS}row"):
        cells = {}
        for c in row.iter(f"{NS}c"):
            v = c.find(f"{NS}v")
            if v is not None:
                col = re.match("[A-Z]+", c.get("r")).group()
                cells[col] = strings[int(v.text)] if c.get("t") == "s" else v.text
        yield cells


def to_number(raw, where):
    """成分表の値を数にする。未測定は None。知らない書き方なら止める。"""
    s = raw.strip().rstrip("†")
    if s == "-":
        return None
    s = s.strip("()")  # (12.3) は推定値。数はそのまま使う
    if s == "Tr":
        return 0  # 微量（最小記載量の半分未満）
    if not re.fullmatch(r"\d+(\.\d+)?(E-?\d+)?", s):
        raise SystemExit(f"読めない値です：{where} = {raw!r}")
    n = round(float(s), 3)  # Excelの中の 9.6999999999999993 を 9.7 に戻す
    return int(n) if n == int(n) else n


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    rows = list(read_rows(sys.argv[1]))

    ids = next((r for r in rows if "ENERC_KCAL" in r.values()), None)
    if ids is None:
        raise SystemExit("成分識別子の行が見つかりません。ファイルを確かめてください。")
    col_of = {v.strip(): k for k, v in ids.items()}
    missing = [v for v in COLUMNS.values() if v not in col_of]
    if missing:
        raise SystemExit(f"列が見つかりません：{missing}")

    foods = []
    for r in rows:
        food_id = r.get("B", "")
        if not re.fullmatch(r"\d{5}", food_id):
            continue
        name = re.sub(r"\s+", " ", r["D"]).strip()
        values = [to_number(r.get(col_of[c], ""), f"{food_id} {c}") for c in COLUMNS.values()]
        half = (food_id[:2] in ("08", "09") or food_id in HALF_IDS) and not NOT_HALF.search(name)
        foods.append([food_id, name, *values, int(half)])

    data = {
        "source": "日本食品標準成分表（八訂）増補2023年から引用",
        "columns": ["id", "name", *COLUMNS, "half"],
        "foods": foods,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # 1食品を1行にして、更新したときの違いを見やすくする
    body = ",\n".join(json.dumps(f, ensure_ascii=False, separators=(",", ":")) for f in foods)
    head = json.dumps({k: data[k] for k in ("source", "columns")}, ensure_ascii=False)[:-1]
    OUT.write_text(f'{head}, "foods": [\n{body}\n]}}\n', encoding="utf-8")
    print(f"{len(foods)}食品を書き出しました：{OUT}")


if __name__ == "__main__":
    main()
