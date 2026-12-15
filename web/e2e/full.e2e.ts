// フル構成（nginx → Java の API → Python の判定サービス → PostgreSQL）を、本物のブラウザで通しで確かめる。
// docker compose up --build で起動してから、FULL_URL=http://localhost:3000 npm run e2e で実行する。
// FULL_URL がないとき（ふだんの npm run e2e）は飛ばす。
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { type Browser, chromium, type Page } from "playwright";

const FULL_URL = process.env.FULL_URL;
const skip = !FULL_URL;

let browser: Browser;
let page: Page;
const errors: string[] = [];
// テストのたびに新しい利用者を作る（値はこのテストの中だけで使う）
const email = `e2e-${randomUUID()}@example.test`;
const password = randomUUID();

before(async () => {
  if (skip) return;
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on("pageerror", (e) => errors.push(e.message));
});

after(async () => {
  await browser?.close();
});

async function register(name: string, ingredients: string, result: "合った" | "合わなかった") {
  await page.getByLabel("商品名").fill(name);
  await page.getByLabel("全成分表示").fill(ingredients);
  await page.getByRole("button", { name: "登録する" }).click();
  const item = page.getByRole("listitem").filter({ hasText: name });
  await item.getByRole("button", { name: result, exact: true }).click();
  await item.locator(result === "合った" ? ".badge-good" : ".badge-bad").waitFor();
}

test("新規登録すると、空の記録から始まる", { skip }, async () => {
  await page.goto(FULL_URL as string);
  await page.getByRole("button", { name: "はじめての方は新規登録" }).click();
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel(/パスワード/).fill(password);
  await page.getByRole("button", { name: "登録する" }).click();
  await page.getByRole("button", { name: "ログアウト" }).waitFor();

  await page.getByRole("button", { name: "記録", exact: true }).click();
  await page.getByText("記録した化粧品 0 個").waitFor();
});

test("記録すると Java が保存し、Python が成分の表記ゆれを統一して判定する", { skip }, async () => {
  await register("しっとり化粧水", "精製水、グリセリン、BG", "合った");
  await register("さっぱり化粧水", "水、エタノール、香料", "合わなかった");

  const item = page.getByRole("listitem").filter({ hasText: "しっとり化粧水" });
  await item.getByRole("button", { name: /成分 3 個を見る/ }).click();
  assert.match((await item.locator(".ingredients").textContent()) ?? "", /^水、グリセリン、BG$/);

  await page.getByRole("button", { name: "判定", exact: true }).click();
  await page.getByLabel("全成分表示").fill("水、エタノール、ナイアシンアミド");
  await page.getByRole("button", { name: "判定する" }).click();
  await page.getByText("合った 1 個・合わなかった 1 個").waitFor();
  const caution = page.getByRole("region", { name: "注意点" });
  assert.match((await caution.textContent()) ?? "", /エタノール/);
});

test("ログアウトして入り直しても、記録は残っている", { skip }, async () => {
  await page.getByRole("button", { name: "ログアウト" }).click();
  await page.getByRole("button", { name: "ログイン" }).waitFor();
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel(/パスワード/).fill(password);
  await page.getByRole("button", { name: "ログイン" }).click();

  await page.getByRole("button", { name: "記録", exact: true }).click();
  await page.getByText("記録した化粧品 2 個").waitFor();
  await page.getByRole("button", { name: "傾向" }).click();
  await page.getByText("合った 1 個・合わなかった 1 個").waitFor();
});

test("フル構成の画面でエラーが起きていない", { skip }, () => {
  assert.deepEqual(errors, []);
});
