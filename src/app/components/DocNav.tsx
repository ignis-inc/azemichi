"use client";

import { useRouter } from "next/navigation";

type DocNavProps = {
  current: string;
};

const NAV_ITEMS = [
  { href: "/kome", label: "お米を売り始めるときの届出", formal: "米穀の出荷又は販売の事業開始届出書" },
  { href: "/kome-shin", label: "お米の新しい届出（電子申請）の下書き", formal: "米穀等取扱事業の開始届出（eMAFF入力の下書き）" },
  { href: "/kome-label", label: "お米のラベルづくり", formal: "玄米及び精米の表示（表のデザイン面と裏の一括表示）" },
  { href: "/eiyo-label", label: "栄養成分表示ラベルづくり", formal: "加工食品の栄養成分表示（推定値）" },
  { href: "/kaigyo", label: "農業をはじめるときの開業届", formal: "個人事業の開業・廃業等届出書（開業）" },
  { href: "/nenkin", label: "農業者年金に加入するときの申込書", formal: "農業者年金通常加入申込書（様式第1号）" },
  { href: "/nouchi", label: "農地を相続・売買したときの届出", formal: "農地法第3条の3第1項の規定による届出書" },
  { href: "/aoiro", label: "青色申告をはじめるときの申請書", formal: "所得税の青色申告承認申請書" },
  { href: "/senjusha", label: "家族に給与を払うときの届出書", formal: "青色事業専従者給与に関する届出書" },
  { href: "/kyuyo-jimusho", label: "給与を払い始めるときの届出", formal: "給与支払事務所等の開設・移転・廃止届出書" },
  { href: "/gennsen-tokurei", label: "源泉所得税の納期をまとめるときの申請", formal: "源泉所得税の納期の特例の承認に関する申請書" },
  { href: "/keiei", label: "経営所得安定対策（補助金）の申請書", formal: "経営所得安定対策等交付金交付申請書（様式第1号A）" },
  { href: "/nintei-nogyosha", label: "認定農業者の申請書づくり", formal: "農業経営改善計画認定申請書" },
];

export default function DocNav({ current }: DocNavProps) {
  const router = useRouter();
  const currentIndex = NAV_ITEMS.findIndex((item) => item.href === current);
  const currentItem = NAV_ITEMS[currentIndex];

  const goPrev = () => {
    if (currentIndex > 0) router.push(NAV_ITEMS[currentIndex - 1].href);
  };

  const goNext = () => {
    if (currentIndex < NAV_ITEMS.length - 1) router.push(NAV_ITEMS[currentIndex + 1].href);
  };

  return (
    <nav className="max-w-2xl mx-auto px-4 pt-6">
      <div className="flex items-center gap-3">
        <button
          onClick={goPrev}
          disabled={currentIndex === 0}
          className="flex-shrink-0 w-16 h-16 flex items-center justify-center rounded-xl border-2 border-green-300 bg-white text-green-700 text-2xl font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:not-disabled:bg-green-50 hover:not-disabled:border-green-500 transition-colors"
          aria-label="前の書類"
        >
          ◀
        </button>

        <div className="flex-1 text-center py-2">
          <p className="text-xl font-bold text-green-800 leading-snug">{currentItem.label}</p>
          <p className="text-xs text-gray-600 mt-1">{currentItem.formal}</p>
          <p className="text-sm text-gray-500 mt-1 font-medium">{currentIndex + 1} / {NAV_ITEMS.length}</p>
        </div>

        <button
          onClick={goNext}
          disabled={currentIndex === NAV_ITEMS.length - 1}
          className="flex-shrink-0 w-16 h-16 flex items-center justify-center rounded-xl border-2 border-green-300 bg-white text-green-700 text-2xl font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:not-disabled:bg-green-50 hover:not-disabled:border-green-500 transition-colors"
          aria-label="次の書類"
        >
          ▶
        </button>
      </div>
    </nav>
  );
}
