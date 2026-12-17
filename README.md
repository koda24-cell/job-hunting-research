# 就職活動｜企業・求人調査

> **リンクが開けない場合**：外部求人は終了・移転・媒体の制限で一時的に開けないことがあります。企業の公式サイトや採用一覧を優先し、[リンク点検記録・代替先](reports/JOB_LINK_AUDIT_2026-11-14.md)も確認してください。GitHub内の企業詳細リンク100件は2026-11-14に存在確認済み（外部求人100件のHTTP到達性を確認した意味ではありません）。

## 企業判断サイト

- [公開サイト](https://koda24-cell.github.io/job-hunting-research/site/)：求人調査・企業判断、検索、比較、JSONバックアップ。
- 個人の評価・選考状況・旧台帳は認証付きクラウド保存領域に移管済み。ログイン後「旧資料・退避バックアップ」から取得できます。
- 公開コードには認証用の公開可能キーのみ配置。秘密鍵、個人バックアップをコミットしないでください。
- 旧コミットや他の調査資料の公開範囲は別途確認が必要です。

## おすすめ順に求人を探す

**▶ [S〜Dランク別・全100件の企業詳細リンク一覧](reports/JOB_RECOMMENDATION_RANKING.md)**

| おすすめ度 | 件数 | 主な基準 |
|---|---:|---|
| **S 最優先** | 7 | ゲーム・イラストの実制作や、近場で経験不問の制作職 |
| **A 有力** | 24 | 本格的な制作職だが、条件・勤務地など確認事項あり |
| **B 条件付き** | 25 | 実務年数、契約社員、隣接職種などの壁あり |
| **C 調査待ち** | 26 | 研修・配属・法人・仕事内容など未確認が多い |
| **D 別軸** | 17 | 事務・QA等、イラスト希望とは距離がある |

**[11/14の最新確認求人](reports/JOB_SEARCH_DAILY_2026-11-14.md)** ／ **[今日11/12の求人](reports/JOB_SEARCH_DAILY_2026-11-12.md)** ／ **[グッズ・広告系7社（アクセアを重点比較）](reports/JOB_SEARCH_DESIGN_GOODS_DECISION_2026-11-12.md)** ／ **[イラスト制作系5社](reports/JOB_SEARCH_FIVE_ILLUSTRATION_DECISION_2026-11-12.md)** ／ **[sprite・ブラザー印刷の詳細比較](reports/JOB_SEARCH_SPRITE_BROTHER_DECISION_2026-11-12.md)** ／ **[東京・大阪×4つの転職サイト：80求人枠](reports/JOB_SEARCH_FOUR_SITES_TOKYO_OSAKA_2026-11-11.md)** ／ **[愛知県の追加候補](reports/JOB_SEARCH_AICHI_CREATIVE_ADDITIONS_2026-11-11.md)** ／ **[ビズリーチ](reports/JOB_SEARCH_BIZREACH_2026-11-11.md)**

※ランクは**応募希望との相性**で、企業の安全性・信用度を判定するものではありません。求人受付状況は応募直前に確認。

個人の応募状況・判断は、ログイン後の自分の記録で管理します。

## 仕事のジャンルから探す

- [イラスト・グッズデザイン](categories/illustration.md)
- [動画・映像](categories/video.md)
- [3DCG・VR](categories/3dcg-vr.md)
- [ゲーム](categories/game.md)
- [Web・デザイン](categories/web-design.md)
- [一般事務・データ入力](categories/office.md)
- [IT・教育](categories/it-education.md)

## 記録ルール
- 募集職種の仕事内容、給与・手取り推定、雇用形態、休日・残業、勤務地・リモート、福利厚生、応募条件とURLを可能な範囲で記録する。
- 求人票に記載された数字と第三者の口コミ・推測は分ける。求人票ごとに条件が異なる場合は混同しない。
- 応募状況（検討中・保留・見送り・応募済み）は本人の判断に応じて更新し、見送り理由を残す。
- このリポジトリはコタマの冒険の開発とは独立した就職活動用の資料。


## 共有と個人ノート（2026-12-17改善）
- 共有URL: https://koda24-cell.github.io/job-hunting-research/site/share.html （閲覧のみ、ログイン不要）。
- 個人ノート: https://koda24-cell.github.io/job-hunting-research/site/?view=jobs&local=1 （ゲストは自分の端末内のみ、ログイン者は本人領域のみ）。
- GitHub Pagesを唯一の公開対象とする。Cloudflareの更新は不要。
- 求人追加時は **site/app.js の既存ID・本人領域を保持**し、重複チェック、雇用形態・勤務地・給与根拠の公開URL・確認日を付ける。東京のイラスト職を優先。変更後は `node sync/build-shared-catalog.cjs` を実行し、`site/index.html` の app.js キャッシュ識別子を `git hash-object site/app.js` に更新する。
- 公開求人には本人の経歴・卒業年・応募情報・判断・メモを含めない。旧履歴については別途プライバシー監査を行い、履歴の破棄や公開範囲の変更は承認なしにしない。
