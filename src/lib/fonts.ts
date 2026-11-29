import type { Locale } from "@/lib/locale-detect";

/**
 * Exact set of Chinese characters displayed as calligraphy accents when browsing
 * in English mode (BrandMark, SectionHeadings, Menu categories, Story pillars).
 * Requesting a subsetted Google Font via `&text=` delivers a single ~12 KB woff2
 * instead of 578 KB of render-blocking CJK font CSS.
 */
const EN_CALLIGRAPHY_SUBSET = Array.from(
  new Set(
    [
      " · ",
      "煎饼刘爱民",
      "正宗风味果蔬煎饼",
      "现做现卖",
      "招牌美味",
      "匠心手作",
      "色香俱全",
      "食客好评",
      "精选菜单",
      "关于煎饼刘",
      "美食图集",
      "来店指南",
      "招牌果蔬煎饼",
      "午市精选",
      "热菜盖饭",
      "鲜汤馄饨",
      "街头小吃",
      "甜煎饼与甜品",
      "手调饮品",
      "丰富口味",
      "清真美味",
      "传统手艺",
      "蔬食友好",
      "人气搭配",
      "匠心工艺",
      "果蔬现榨",
      "丰俭由人",
      "归零创业",
      "摊面糊刷酱加料趁热享用",
    ].join("")
  )
).join("");

export function getCalligraphyStylesheetHref(locale: Locale): string {
  if (locale === "zh") {
    // LXGW WenKai Screen (霞鹜文楷屏幕版): clear, highly legible Kaishu calligraphy with crisp web proportions
    return "https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.css";
  }
  if (locale === "zh-Hant") {
    // LXGW WenKai TC (霞鶩文楷繁體): upright Kaishu calligraphy in 400 + 700 weights on Google Fonts
    return "https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&display=swap";
  }
  return `https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&text=${encodeURIComponent(
    EN_CALLIGRAPHY_SUBSET
  )}&display=swap`;
}
