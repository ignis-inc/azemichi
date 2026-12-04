import type { Metadata } from "next";
import { pageMetadata } from "../site";

// /eiyo-label は client component のため、この layout で固有のメタ情報を付与する。
export const metadata: Metadata = pageMetadata({
  title: "栄養成分表示ラベルづくり（無料・ログイン不要）",
  description:
    "切り干し大根・干し椎茸・ジャムなど、農家の加工品の栄養成分表示（推定値）を、材料と重さを入れるだけで計算し、A4シール用紙向けのPDFにできます。入力内容は、この端末の中だけで扱います。",
  path: "/eiyo-label",
});

export default function EiyoLabelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
