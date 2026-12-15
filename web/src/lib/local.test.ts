import assert from "node:assert/strict";
import { test } from "node:test";
import { DATA_KEY, type KeyValueStore, LocalApi } from "./local.ts";

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

test("自分の記録は空から始まり、保存した記録は開き直しても残る", async () => {
  const store = memoryStore();
  const first = new LocalApi({ store });
  assert.equal(first.demo, false);
  assert.deepEqual(await first.listProducts(), []);

  const p = await first.createProduct({ name: "愛用の化粧水", category: "toner", ingredientsText: "精製水、BG" });
  await first.addUsage(p.id, { startedOn: "2026-12-01", result: "good", memo: "乾燥しない" });

  const reopened = new LocalApi({ store });
  const [saved] = await reopened.listProducts();
  assert.equal(saved.name, "愛用の化粧水");
  assert.deepEqual(saved.ingredients, ["水", "BG"]);
  assert.equal(saved.latestResult, "good");
  assert.equal(saved.usages[0].memo, "乾燥しない");

  // 開き直した後に登録しても、番号が重ならない
  const next = await reopened.createProduct({ name: "乳液", category: "emulsion", ingredientsText: "水、スクワラン" });
  assert.notEqual(next.id, saved.id);
});

test("判定と傾向は、自分の記録だけを使う", async () => {
  const api = new LocalApi({ store: memoryStore() });
  const good = await api.createProduct({ name: "A", category: "toner", ingredientsText: "水、グリセリン" });
  const bad = await api.createProduct({ name: "B", category: "toner", ingredientsText: "水、エタノール" });
  await api.addUsage(good.id, { startedOn: "2026-12-01", result: "good" });
  await api.addUsage(bad.id, { startedOn: "2026-12-01", result: "bad" });

  const { judgement } = await api.judge("水、エタノール、ナイアシンアミド");
  assert.equal(judgement.goodTotal, 1);
  assert.deepEqual(
    judgement.caution.map((f) => f.ingredient),
    ["エタノール"],
  );
  assert.ok(judgement.lowData);
});

test("書き出したバックアップを、別のブラウザで読み込める", async () => {
  const from = new LocalApi({ store: memoryStore() });
  const p = await from.createProduct({ name: "クリーム", brand: "自分", category: "cream", ingredientsText: "水、シア脂" });
  await from.addUsage(p.id, { startedOn: "2026-11-01", endedOn: "2026-11-30", result: "bad" });

  const toStore = memoryStore();
  const to = new LocalApi({ store: toStore });
  assert.equal(to.importData(from.exportData()), 1);
  assert.deepEqual(await to.listProducts(), await from.listProducts());
  assert.ok(toStore.data.has(DATA_KEY));
});

test("このアプリのものではないファイルや壊れたファイルは読み込まず、今の記録を残す", async () => {
  const api = new LocalApi({ store: memoryStore() });
  await api.createProduct({ name: "残る記録", category: "toner", ingredientsText: "水" });

  assert.throws(() => api.importData("{ not json"), /読み取れませんでした/);
  assert.throws(() => api.importData(JSON.stringify({ products: [] })), /このアプリのバックアップではありません/);
  assert.throws(
    () => api.importData(JSON.stringify({ format: "skin-match-backup", version: 1, products: [{ name: "x" }] })),
    /1 件目/,
  );
  assert.equal((await api.listProducts())[0].name, "残る記録");
});

test("保存先がいっぱいなどで保存できないときは、エラーで知らせる", async () => {
  const full: KeyValueStore = {
    getItem: () => null,
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  const api = new LocalApi({ store: full });
  await assert.rejects(api.createProduct({ name: "A", category: "toner", ingredientsText: "水" }), /保存できませんでした/);
});

test("保存できなかった変更は取り消され、記録に残らない", async () => {
  const api = new LocalApi({
    store: {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    },
  });
  await assert.rejects(api.createProduct({ name: "A", category: "toner", ingredientsText: "水" }));
  assert.deepEqual(await api.listProducts(), []);
});
