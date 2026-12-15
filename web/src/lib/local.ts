// サーバーなしで、ブラウザの中だけで動く記録の保存先。
// 自分の記録は端末のブラウザ（localStorage）にだけ保存し、どこにも送らない。
// サンプル（架空の利用者）のときは保存先を渡さず、再読み込みで元に戻る。
import type { Api, JudgeResponse, NewProduct, NewUsage, Product, Usage } from "./api.ts";
import { CATEGORY_LABEL } from "./api.ts";
import { normalize } from "./ingredients.ts";
import { insights, judge, type Judgement, type UsageResult } from "./judge.ts";

/** localStorage と同じ形。テストでは Map で代わりに使う */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DATA_KEY = "skin-match-data-v1";
const FORMAT = "skin-match-backup";

interface SavedData {
  format: typeof FORMAT;
  version: 1;
  products: Product[];
}

export class LocalApi implements Api {
  readonly demo: boolean;
  private products: Product[] = [];
  private nextId = 1;
  private nextUsageId = 1;
  private readonly store?: KeyValueStore;

  /** store を渡すと、変更のたびにそこへ保存する。渡さないとメモリの中だけ */
  constructor(options: { store?: KeyValueStore; demo?: boolean } = {}) {
    this.store = options.store;
    this.demo = options.demo ?? false;
    const saved = this.store?.getItem(DATA_KEY);
    if (saved) this.load(parse(saved));
  }

  protected make(input: NewProduct, createdAt = new Date().toISOString()): Product {
    const ingredients = normalize(input.ingredientsText);
    if (!input.name.trim()) throw new Error("商品名を入れてください");
    if (ingredients.length === 0) throw new Error("成分を読み取れませんでした");
    const p: Product = {
      id: this.nextId++,
      name: input.name.trim(),
      brand: input.brand?.trim() || undefined,
      category: input.category,
      ingredients,
      usages: [],
      createdAt,
    };
    this.products.unshift(p);
    return p;
  }

  protected pushUsage(p: Product, u: NewUsage): void {
    if (u.endedOn && u.endedOn < u.startedOn) throw new Error("やめた日は使い始めた日より後にしてください");
    p.usages = [{ id: this.nextUsageId++, ...u }, ...p.usages].sort((a, b) =>
      b.startedOn.localeCompare(a.startedOn),
    );
    p.latestResult = p.usages.find((x) => x.result)?.result;
  }

  private save(): void {
    if (!this.store) return;
    const data: SavedData = { format: FORMAT, version: 1, products: this.products };
    try {
      this.store.setItem(DATA_KEY, JSON.stringify(data));
    } catch {
      throw new Error("このブラウザに保存できませんでした。プライベートブラウズを解除するか、容量を空けてください");
    }
  }

  private load(products: Product[]): void {
    this.products = products;
    this.nextId = Math.max(0, ...products.map((p) => p.id)) + 1;
    this.nextUsageId = Math.max(0, ...products.flatMap((p) => p.usages.map((u) => u.id))) + 1;
  }

  private records(): UsageResult[] {
    return this.products.flatMap((p) => (p.latestResult ? [{ result: p.latestResult, ingredients: p.ingredients }] : []));
  }

  async listProducts(): Promise<Product[]> {
    return structuredClone(this.products);
  }

  /** 変更して保存する。途中で失敗したら、変更前に戻す（画面と保存内容がずれないように） */
  private change<T>(fn: () => T): T {
    const before = { products: structuredClone(this.products), nextId: this.nextId, nextUsageId: this.nextUsageId };
    try {
      const result = fn();
      this.save();
      return result;
    } catch (e) {
      Object.assign(this, before);
      throw e;
    }
  }

  async createProduct(input: NewProduct): Promise<Product> {
    return structuredClone(this.change(() => this.make(input)));
  }

  async deleteProduct(id: number): Promise<void> {
    this.change(() => {
      this.products = this.products.filter((p) => p.id !== id);
    });
  }

  async addUsage(productId: number, u: NewUsage): Promise<Product> {
    return structuredClone(
      this.change(() => {
        const p = this.products.find((x) => x.id === productId);
        if (!p) throw new Error("化粧品が見つかりません");
        this.pushUsage(p, u);
        return p;
      }),
    );
  }

  async judge(ingredientsText: string): Promise<JudgeResponse> {
    const candidate = normalize(ingredientsText);
    if (candidate.length === 0) throw new Error("成分を読み取れませんでした");
    return { candidate, judgement: judge(candidate, this.records()) };
  }

  async insights(): Promise<Judgement> {
    return insights(this.records());
  }

  /** バックアップ用の JSON。別の端末やブラウザに移すときにも使う */
  exportData(): string {
    const data: SavedData = { format: FORMAT, version: 1, products: this.products };
    return JSON.stringify(data, null, 2);
  }

  /** バックアップを読み込み、今の記録と置き換える。読み込んだ件数を返す */
  importData(json: string): number {
    const products = parse(json);
    this.change(() => this.load(products));
    return products.length;
  }
}

/** 保存データやバックアップを読み、形が正しいか確かめる。成分は表記ゆれを統一し直す */
function parse(json: string): Product[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("バックアップのファイルを読み取れませんでした");
  }
  if (!isRecord(data) || data.format !== FORMAT || !Array.isArray(data.products)) {
    throw new Error("このアプリのバックアップではありません");
  }
  const products = data.products.map((raw, i): Product => {
    if (
      !isRecord(raw) ||
      typeof raw.id !== "number" ||
      typeof raw.name !== "string" ||
      !(typeof raw.category === "string" && raw.category in CATEGORY_LABEL) ||
      !Array.isArray(raw.ingredients) ||
      !Array.isArray(raw.usages)
    ) {
      throw new Error(`バックアップの ${i + 1} 件目の形が正しくありません`);
    }
    const usages: Usage[] = raw.usages.filter(isRecord).flatMap((u): Usage[] =>
      typeof u.id === "number" && typeof u.startedOn === "string"
        ? [
            {
              id: u.id,
              startedOn: u.startedOn,
              endedOn: typeof u.endedOn === "string" ? u.endedOn : undefined,
              result: u.result === "good" || u.result === "bad" ? u.result : undefined,
              memo: typeof u.memo === "string" ? u.memo : undefined,
            },
          ]
        : [],
    );
    return {
      id: raw.id,
      name: raw.name,
      brand: typeof raw.brand === "string" ? raw.brand : undefined,
      category: raw.category as Product["category"],
      ingredients: normalize(raw.ingredients.filter((x): x is string => typeof x === "string").join("、")),
      latestResult: usages.find((u) => u.result)?.result,
      usages,
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
    };
  });
  // 値のない項目（undefined）を落とし、保存したときと同じ形にそろえる
  return JSON.parse(JSON.stringify(products)) as Product[];
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** ブラウザの localStorage。使えない環境（一部のプライベートブラウズなど）では undefined */
export function browserStore(): KeyValueStore | undefined {
  try {
    const probe = "skin-match-probe";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return undefined;
  }
}
