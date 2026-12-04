import type { MetadataRoute } from "next";
import { SITE_URL } from "./site";

// 新しいページ（フォルダ）を追加したら、このファイルにもパスを必ず追記してください。
// 追加を忘れると検索エンジンに登録されず、検索結果に表示されなくなります。

// 公開ページを列挙して sitemap.xml を生成する。
// /api/*（PDF生成）や /__forms.html（Netlify検出用）はクロール不要なので含めない。
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const paths = [
    "/",
    "/chokkura",
    "/tool",
    "/kome",
    "/kome-shin",
    "/kome-label",
    "/eiyo-label",
    "/nenkin",
    "/nouchi",
    "/aoiro",
    "/keiei",
    "/nintei-nogyosha",
    "/yougo",
    "/privacy",
    "/kicho",
    "/senjusha",
    "/kyuyo-jimusho",
    "/gennsen-tokurei",
    "/boujo",
    "/nisshi",
    "/kaigyo",
    "/kaigyo-set",
    "/dashboard",
    "/kiroku",
    "/higai",
    "/tedori",
  ];

  return paths.map((path) => ({
    url: `${SITE_URL}${path === "/" ? "" : path}`,
    lastModified,
    changeFrequency: "monthly",
    priority: path === "/" ? 1 : 0.8,
  }));
}
