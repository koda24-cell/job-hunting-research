# 求人リンク点検記録（2026-11-14）

## 検査範囲と信頼性
- GitHub `main` の `companies/` に**100件**の会社調査Markdownが存在。
- `JOB_RECOMMENDATION_RANKING.md` の**企業詳細への相対リンク100件／重複なし、参照先のパス100件すべて存在**。これはリポジトリの整合性の確認であり、GitHub閲覧画面そのものの接続障害がゼロと保証するものではない。
- **外部の企業・求人URLを全件HTTP検査したわけではない**。以下は頻繁に参照するものから公開Web経由で個別に確認した結果。作業コンテナからの直接HTTPはDNS障害のため未実施。公開Webの閲覧不可＝恒久的404と決めつけない。
- 求人は公開時期が変わる。**個別求人→企業の採用一覧→会社公式トップ**の順にフォールバックする。

## 検証済み・復旧用リンク
| 企業 | 直接求人・採用情報 | 代替となる安定リンク | 2026-11-14 |
|---|---|---|---|
| 丸眞 | https://marushinkk.co.jp/recruit/ | https://marushinkk.co.jp/recruit-guidelines/ | **wwwを付けないURLで閲覧確認**。wwwありの同パスは公開Webから取得エラー。リクナビNEXT会社別求人一覧 https://next.rikunabi.com/company/1383872965/ も確認 |
| セメディア | https://semedia.jp/recruitment.html | https://en-gage.net/user/search/desc/15948563/ | 両方内容確認 |
| ソニックパワード | https://www.sonicpowered.co.jp/_idx-recruit/stars/SP16-3.html | https://www.sonicpowered.co.jp/ | 2D/3Dデザイン職の公式募集を確認 |
| デジタルギア | https://d-gear.biz/recruit/illustrator-tokyo | https://d-gear.biz/recruit | 公式東京イラスト職の掲載確認 |
| インフィニブレイン | https://www.infini-brain.co.jp/recruit_il.php | https://www.infini-brain.co.jp/recruit.php | 公式イラスト正社員募集を確認 |
| KMS | https://herp.careers/v1/kms3/kGCewNrNLu-0 | https://herp.careers/v1/kms3 | 27卒・既卒枠の公式募集を確認 |
| ZigZaGame | https://doda.jp/DodaFront/View/JobSearchDetail/j_jid__3015940518/ | https://zigzagame.com/ | **求人掲載期間2026-09-24〜2026-11-18**。掲載期間終了後に削除される可能性。現在閲覧可能でも応募受付継続を保証しない |
| にじげん刈谷 | https://townwork.net/viewjob/jobid_4bbd5a12d81b070f/ | https://nijigen-works.jp/facility/nijigen-kariya/ | タウンワークの掲載内容確認。事業所公式は求人応募の代替ではなく問い合わせ先の確認用 |
 
## 既存資料の修正
- READMEのランク集計をランキング本体の**S 7／A 24／B 25／C 26／D 17／除外1（計100）**へ同期。
- 丸眞の個社資料のURLを **`https://marushinkk.co.jp/recruit/`（wwwなし）**に統一し、公式応募フォームと会社別求人一覧を掲載。リクナビの検索クエリURLを会社別の安定した求人一覧に置き換えた。

## 接続できないときの見分け方
1. **GitHub内部リンク**：404ならランキングの対象ファイルの存在を確認。GitHub自体が繋がらない・読み込まれないならGitHub側・ネットワーク側の一時障害の可能性。
2. **企業公式**：wwwあり／なし、https/httpの切替は、企業公式検索で現行のドメインが確認できた場合のみ実施。非公式な類似ドメインは使わない。
3. **求人媒体**：掲載期限終了・応募停止・ログイン・地域制限・一時ブロック（403/429）を404と区別。個別URLが消えた場合、同じ会社の公式採用一覧へ案内する。
4. **DNS／タイムアウト**：ページが存在していても実行環境やネットワーク次第で失敗する。別経路の公開Webで照合し、未確認は未確認のまま記録する。

※これは**重要企業の抜粋点検**。全外部URLの継続監視・全面修正はまだ行っていない。
