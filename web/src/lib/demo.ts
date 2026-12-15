// サンプル：架空の利用者の記録。初めて開いた人や面接官が、記録なしで動きを試すために使う。
// 商品名・ブランドはすべて架空。成分表示は一般的な化粧品によくある成分で作った例。
import type { NewUsage, Product } from "./api.ts";
import { LocalApi } from "./local.ts";

interface Seed {
  name: string;
  brand: string;
  category: Product["category"];
  text: string;
  usage?: NewUsage;
}

const SEEDS: Seed[] = [
  {
    name: "しっとり化粧水",
    brand: "架空ブランドA",
    category: "toner",
    text: "水、グリセリン、BG、セラミドNP、ヒアルロン酸Na、ベタイン、フェノキシエタノール",
    usage: { startedOn: "2026-04-01", endedOn: "2026-06-30", result: "good", memo: "乾燥しにくくなった" },
  },
  {
    name: "やさしい乳液",
    brand: "架空ブランドB",
    category: "emulsion",
    text: "水、スクワラン、グリセリン、セラミドNP、BG、ベヘニルアルコール、カルボマー、フェノキシエタノール",
    usage: { startedOn: "2026-05-01", endedOn: "2026-07-31", result: "good" },
  },
  {
    name: "保湿クリーム",
    brand: "架空ブランドA",
    category: "cream",
    text: "水、グリセリン、シア脂、セラミドNP、セラミドAP、コレステロール、BG、フェノキシエタノール",
    usage: { startedOn: "2026-06-10", result: "good", memo: "夜だけ使用" },
  },
  {
    name: "アミノ酸洗顔フォーム",
    brand: "架空ブランドC",
    category: "cleanser",
    text: "水、グリセリン、ラウロイルメチルタウリンNa、ココイルグリシンK、BG、フェノキシエタノール",
    usage: { startedOn: "2026-03-15", result: "good" },
  },
  {
    name: "さっぱり化粧水",
    brand: "架空ブランドD",
    category: "toner",
    text: "精製水、エタノール、ブチレングリコール、メントール、香料、メチルパラベン",
    usage: { startedOn: "2026-02-01", endedOn: "2026-02-14", result: "bad", memo: "2週間で赤みが出た" },
  },
  {
    name: "ブライトニング美容液",
    brand: "架空ブランドE",
    category: "serum",
    text: "水、エタノール、DPG、アスコルビルグルコシド、香料、フェノキシエタノール",
    usage: { startedOn: "2026-07-20", endedOn: "2026-08-05", result: "bad", memo: "ピリピリした" },
  },
  {
    name: "UVミルク",
    brand: "架空ブランドF",
    category: "sunscreen",
    text: "水、エタノール、メトキシケイヒ酸エチルヘキシル、酸化亜鉛、BG、フェノキシエタノール",
    usage: { startedOn: "2026-10-15" },
  },
];

/** 判定画面で「例を入れる」に使う、架空の候補 */
export const DEMO_CANDIDATES = [
  {
    label: "例1：セラミド美容液",
    text: "水、グリセリン、BG、セラミドNP、ナイアシンアミド、フェノキシエタノール",
  },
  {
    label: "例2：ミスト化粧水",
    text: "精製水、エタノール、ヒアルロン酸ナトリウム、香料、BG",
  },
];

/** サンプル：架空の利用者の記録で動く。保存はせず、再読み込みで元に戻る */
export class DemoApi extends LocalApi {
  constructor() {
    super({ demo: true });
    // 新しく登録した物ほど上に来るよう、古い順に作る
    [...SEEDS].reverse().forEach((s, i) => {
      const p = this.make(
        { name: s.name, brand: s.brand, category: s.category, ingredientsText: s.text },
        new Date(2026, 9, 2 + i).toISOString(),
      );
      if (s.usage) this.pushUsage(p, s.usage);
    });
  }
}
