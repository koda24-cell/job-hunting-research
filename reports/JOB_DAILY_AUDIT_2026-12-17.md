# 2026-12-17 求人日次監査（部分実施）

開始 main 70783696155ed1c9d1338fe0921de96514f37199、app.js blob 021c351c49ff30af6b40d17ce1f2df4603154b50。734行・734個の一意ID。AGENTS.mdは404、READMEを確認。最新機械監査と候補キューは12/16付、734件、同じsourceSha256を報告しているが当日実行・元データハッシュ再計算は未確認。630 URLの内訳はHTTP到達535、404等26、その他確認不能69。応募URLなし276、公式URLなし308、記録済終了6、12/16時点期限経過5。12/17の機械監査としては計上しない。

## 既存精査
- 174: 同一リンクの経験者求人期限2027-03-07を確認し修正。公式店舗一覧も照合。https://doda.jp/DodaFront/View/JobSearchDetail/j_jid__3016482984/ https://www.okachi-sec.co.jp/office/ 旧別求人と区別。
- 179: 旧doda期限12/16経過、別の未経験営業の転載は2027/1/31期限。原票・公式取得不能、旧求人は終了断定せず。https://doda.jp/DodaFront/View/JobSearchDetail/j_jid__3015975245/ https://jp.indeed.com/viewjob?jk=3c9f68f033494b51
- 206: 転職EX旧原文取得、現行募集未確認。https://tenshoku-ex.jp/job_41114758
- 89: 公式採用ページ取得、個別求人との一致・継続未確定。https://www.mecha-mate.co.jp/recruit/index.html
- 5: 公式キャリア採用ページ取得、旧求人との一致・継続未確定。https://tsuchiya-screen.co.jp/recruit/career/
- 274: Green旧求人本文と公式一覧取得、現行同一枠の再募集未確定。https://www.green-japan.com/company/4466/job/57404 https://hrmos.co/pages/nowproduction/jobs
- 544: 個別URL取得不能、未検査。https://herp.careers/v1/kms3/ds43APibGNVR
- 既存の外部情報部分確認6 ID（5,89,174,179,206,274）、個別原文取得4 ID（174,179,206,274）、全項目精査完了0。未着手または取得失敗728 ID（開始時全ID集合から上記6を除く）。全734 IDの完全精査は残存。再開は前回監査queueの205,118,57,82,108,544,640を優先し、残り全IDを順次。部分確認済み6件の不足も再検査する。

## 新規探索
3地域を検索。12/16自動収集11ソース全成功・22求人候補・新規法人名候補8、当日結果ではない。通常検索で候補を確認。トーガシ1法人1求人を条件付きで追加（愛知・東京・大阪の共通求人で重複カウントなし）。グラフィック・空間、正社員、35.74～63.6万円、123日、固定45h、4ソフト実務使用水準、賞与・年収記載差あり。https://doda.jp/DodaFront/View/JobSearchDetail/j_jid__3016384351/-tab__jd/ https://www.tohgashi.co.jp/about/ 。本人非公開除外データ照合不能。新規本人評価は未設定。
- アイワット：月21.5～23.5万円、給与下限不足、業界未経験と職種経験の区別未確定、追加保留。https://www.r-agent.com/viewjob/jk5ee7317f054fd0b2/ https://www.iwat.co.jp/corporate/profile/
- Rispondere：ハローワーク求人期限2027/2/28だが公式ではデザイン募集停止。掲載の食い違いを理由に登録保留。https://www.hellowork.mhlw.go.jp/kensaku/GECA110010.do?action=dispDetailBtn&kJKbn=1&kJNo=2302081104161&screenId=GECA110010 https://rispondere.co.jp/recruit.html
- アビーズ3：別媒体で掲載中だがデザイナー実務必須、doda旧枠期限経過。八木クリエイティブ：実務2年以上。シーズラボ：指図書等実務必須。追加しない。匿名の愛知DTP、東京ゲームイラストは法人照合不能で除外。アヴェンジャーズ、タピオカ、グルマンディーズ、エイコー、HACS、アクアスター、JORO、クラツクスは既存法人（表記差含む）、新規に数えない。JORO旧掲載12/16期限経過候補、個別ID同定は次回。検索結果の網羅数・全自動候補の審査件数は未集計。

## 保存・検査
app.js更新コミット bedfb6531186b8e694503208a91450a251efe6ac、既存2件修正・1件追加、735行・一意ID735、既存の他732行とinitialStateを保持。追加求人はイラスト専業0、その他制作1。30社との差29。新規追加は3地域対応の1法人であり3社ではない。既存募集終了の新規確定0、期限経過を今回確認1、誤期限修正1、リンク補完2 ID。公開2サイトは取得失敗、ブラウザ回帰・配信・JS全体構文検査未確認。個人データ、同期、認証、フィルターを変更していない。全件精査・30法人追加未達。
