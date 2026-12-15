import { useCallback, useEffect, useMemo, useState } from "react";
import { InsightsView } from "./components/InsightsView.tsx";
import { JudgeView } from "./components/JudgeView.tsx";
import { LoginView } from "./components/LoginView.tsx";
import { RecordsView } from "./components/RecordsView.tsx";
import { type Api, ApiError, HttpApi, type Product } from "./lib/api.ts";
import { DemoApi } from "./lib/demo.ts";
import { browserStore, LocalApi } from "./lib/local.ts";

declare const __DEMO__: boolean;
declare const __API_URL__: string;
declare const __REPO_URL__: string;
declare const __FULL_APP_URL__: string;

type Tab = "judge" | "records" | "insights";
/** サーバーなし版の使い方：自分の記録（端末に保存）か、サンプル（架空の利用者）か */
type Mode = "mine" | "sample";
const MODE_KEY = "skin-match-mode";
const TABS: { id: Tab; label: string }[] = [
  { id: "judge", label: "判定" },
  { id: "records", label: "記録" },
  { id: "insights", label: "傾向" },
];

const TOKEN_KEY = "skin-match-token";
const storage = {
  get: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, v: string | null) => {
    try {
      if (v) localStorage.setItem(key, v);
      else localStorage.removeItem(key);
    } catch {
      // 保存できない環境でも、このタブの間はそのまま使える
    }
  },
};
const localStore = __DEMO__ ? browserStore() : undefined;

export function App() {
  const [token, setToken] = useState<string | null>(() => (__DEMO__ ? null : storage.get(TOKEN_KEY)));
  const [mode, setMode] = useState<Mode>(() => (storage.get(MODE_KEY) === "sample" ? "sample" : "mine"));
  const http = useMemo(() => new HttpApi(__API_URL__, () => token), [token]);
  const api: Api = useMemo(() => {
    if (!__DEMO__) return http;
    return mode === "sample" ? new DemoApi() : new LocalApi({ store: localStore });
  }, [http, mode]);
  const [tab, setTab] = useState<Tab>("judge");
  const [products, setProducts] = useState<Product[]>([]);
  const [loaded, setLoaded] = useState(false);

  const updateToken = useCallback((t: string | null) => {
    storage.set(TOKEN_KEY, t);
    setToken(t);
  }, []);

  const changeMode = (m: Mode) => {
    storage.set(MODE_KEY, m);
    setMode(m);
    setLoaded(false);
  };

  const reload = useCallback(async () => {
    try {
      setProducts(await api.listProducts());
      setLoaded(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) updateToken(null);
    }
  }, [api, updateToken]);

  const loggedIn = __DEMO__ || token !== null;
  useEffect(() => {
    if (loggedIn) void reload();
  }, [loggedIn, reload]);

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <span className="logo" aria-hidden="true">◐</span>
          <div>
            <h1>肌に合う次の一本</h1>
            <p className="tagline">自分の記録から、次に試す化粧品の共通点と注意点を見つける</p>
          </div>
        </div>
        {!__DEMO__ && token && (
          <button
            type="button"
            className="link"
            onClick={async () => {
              await http.logout().catch(() => undefined);
              updateToken(null);
            }}
          >
            ログアウト
          </button>
        )}
      </header>

      {__DEMO__ && (
        <div className="mode-bar">
          <fieldset className="segmented" aria-label="使う記録">
            <button type="button" aria-pressed={mode === "mine"} onClick={() => changeMode("mine")}>
              自分の記録
            </button>
            <button type="button" aria-pressed={mode === "sample"} onClick={() => changeMode("sample")}>
              サンプルで試す
            </button>
          </fieldset>
          <p className="demo-banner">
            {mode === "mine" ? (
              localStore ? (
                <>記録はこの端末のブラウザにだけ保存され、どこにも送信されません。登録は不要です。</>
              ) : (
                <strong>このブラウザでは保存できないため、ページを閉じると記録が消えます（プライベートブラウズを解除してください）。</strong>
              )
            ) : (
              <>架空の利用者の記録（合った4個・合わなかった2個）で動きを試せます。入力した内容は保存されません。</>
            )}{" "}
            {__FULL_APP_URL__ && (
              <>
                <a href={__FULL_APP_URL__}>ログイン版（どの端末からでも同じ記録）</a>{" "}
              </>
            )}
            <a href={__REPO_URL__}>ソースコード</a>
          </p>
        </div>
      )}

      {!loggedIn ? (
        <LoginView api={http} onToken={updateToken} />
      ) : (
        <>
          <nav className="tabs" aria-label="画面の切り替え">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={tab === t.id ? "tab active" : "tab"}
                aria-current={tab === t.id ? "page" : undefined}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <main key={mode}>
            {tab === "judge" && __DEMO__ && mode === "mine" && loaded && products.length === 0 && (
              <section className="card welcome">
                <h2>はじめに</h2>
                <ol>
                  <li>「記録」で、使ったことのある化粧品と全成分表示を登録する</li>
                  <li>それぞれ「合った／合わなかった」を選ぶ（合った物が3個以上あると判定が安定します）</li>
                  <li>気になる候補の全成分表示を、ここに貼り付けて判定する</li>
                </ol>
                <div className="examples">
                  <button type="button" className="primary" onClick={() => setTab("records")}>
                    記録を始める
                  </button>
                  <button type="button" className="chip" onClick={() => changeMode("sample")}>
                    先にサンプルで試す
                  </button>
                </div>
              </section>
            )}
            {tab === "judge" && <JudgeView api={api} />}
            {tab === "records" && (
              <RecordsView
                api={api}
                products={products}
                reload={reload}
                backup={api instanceof LocalApi && !api.demo ? api : undefined}
              />
            )}
            {tab === "insights" && <InsightsView api={api} />}
          </main>
        </>
      )}
      {__DEMO__ && mode === "sample" && (
        <footer className="footer">
          <span>サンプルの化粧品名・ブランドはすべて架空です。</span>
        </footer>
      )}
    </div>
  );
}
