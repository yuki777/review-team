# Changelog

## [v4.9.12](https://github.com/yuki777/review-team/compare/v4.9.11...v4.9.12) - 2026-12-22

- 主担当と `--team opus` を Claude Opus 5.6 に更新 by @yuki777 in https://github.com/yuki777/review-team/pull/240

## [v4.9.11](https://github.com/yuki777/review-team/compare/v4.9.10...v4.9.11) - 2026-12-21

- PRキャッシュの HTTPS fetch で対象ホストの認証を gh に統一する by @yuki777 in https://github.com/yuki777/review-team/pull/237
- macOS で Grok 内部の Git による Command Line Tools のインストール要求を防ぐ by @yuki777 in https://github.com/yuki777/review-team/pull/238

## [v4.9.10](https://github.com/yuki777/review-team/compare/v4.9.9...v4.9.10) - 2026-12-18

- afterClone のパスで ~/・$HOME/・${HOME}/ に対応する by @yuki777 in https://github.com/yuki777/review-team/pull/234

## [v4.9.9](https://github.com/yuki777/review-team/compare/v4.9.8...v4.9.9) - 2026-12-17

- レビュー用クローンを読み取り専用にする前に afterClone フックを実行する by @yuki777 in https://github.com/yuki777/review-team/pull/232

## [v4.9.8](https://github.com/yuki777/review-team/compare/v4.9.7...v4.9.8) - 2026-12-17

- ウォッチの再レビューで登録時の制限時間を引き継ぐ by @yuki777 in https://github.com/yuki777/review-team/pull/229

## [v4.9.7](https://github.com/yuki777/review-team/compare/v4.9.6...v4.9.7) - 2026-12-17

- Grok 4.7 をレビュアーとして再び選べるようにする by @yuki777 in https://github.com/yuki777/review-team/pull/226

## [v4.9.6](https://github.com/yuki777/review-team/compare/v4.9.5...v4.9.6) - 2026-12-16

- rt --loop の使用予定でも Claude Team の主担当とレビュアーを区別する by @yuki777 in https://github.com/yuki777/review-team/pull/224

## [v4.9.5](https://github.com/yuki777/review-team/compare/v4.9.4...v4.9.5) - 2026-12-15

- PR 総評で Claude の主担当とレビュアーに契約別の表示名を付ける by @yuki777 in https://github.com/yuki777/review-team/pull/221
- tagpr のリリース PR のマージ・リリース許可を窓口の運用に追記する by @yuki777 in https://github.com/yuki777/review-team/pull/223

## [v4.9.4](https://github.com/yuki777/review-team/compare/v4.9.3...v4.9.4) - 2026-12-15

- agy にクローンだけを読める許可を実行限りの設定で渡し、.git の読み取りで空のレビューになるのを防ぐ by @yuki777 in https://github.com/yuki777/review-team/pull/219

## [v4.9.3](https://github.com/yuki777/review-team/compare/v4.9.2...v4.9.3) - 2026-12-15

- 窓口で日本語を優先し、レビュー・検証の委任先を実装者と別のプロバイダーに限定する by @yuki777 in https://github.com/yuki777/review-team/pull/217

## [v4.9.2](https://github.com/yuki777/review-team/compare/v4.9.1...v4.9.2) - 2026-12-14

- rt --loop の各 scan 開始時に主担当とレビュアーの CLI・モデル・effort を表示する by @yuki777 in https://github.com/yuki777/review-team/pull/215

## [v4.9.1](https://github.com/yuki777/review-team/compare/v4.9.0...v4.9.1) - 2026-12-14

- Codex のレビュアーを GPT 6.3 Astra にする by @yuki777 in https://github.com/yuki777/review-team/pull/213

## [v4.9.0](https://github.com/yuki777/review-team/compare/v4.8.1...v4.9.0) - 2026-12-11

- rt --loop の --interval 既定値を10分から5分にする by @yuki777 in https://github.com/yuki777/review-team/pull/211

**動作の変更**: `rt --loop` で `--interval` を省略し、設定ファイルの `loop.interval` も無いときの待ち時間が10分から5分になりました。従来どおりにしたいときは `--interval 10` を付けるか、設定ファイルの `loop.interval` に 10 を書いてください。

## [v4.8.1](https://github.com/yuki777/review-team/compare/v4.8.0...v4.8.1) - 2026-12-10

- CLAUDE_CONFIG_DIR を付けて登録したウォッチの再レビューを、同じ設定ディレクトリで起動する by @yuki777 in https://github.com/yuki777/review-team/pull/208

## [v4.8.0](https://github.com/yuki777/review-team/compare/v4.7.3...v4.8.0) - 2026-12-10

- scan で対象にしない PR の作成者を、設定ファイルの excludeAuthors で足せるようにする by @yuki777 in https://github.com/yuki777/review-team/pull/205

**新しい機能**: 設定ファイル（config.json）の `excludeAuthors` に、`rt --loop`（scan）で対象にしない PR の作成者を書けるようになりました。自前でホストした Renovate のように、別の名前で動く bot の PR を対象から外せます。GitHub のログイン名の配列で、bot は `名前[bot]` か `app/名前` と書きます（例: `"excludeAuthors": ["example-renovate[bot]"]`）。Renovate（renovate[bot]）は、今までどおり書かなくても対象になりません。scan が PR を探すたびに読むので、`rt --loop` を動かしたままでも次の scan から変わります。キーが無ければ、動作は今までと変わりません。

## [v4.7.3](https://github.com/yuki777/review-team/compare/v4.7.2...v4.7.3) - 2026-12-09

- fix: rt --loop が、消えた node の場所を覚えたまま scan に失敗し続けないようにする by @yuki777 in https://github.com/yuki777/review-team/pull/203

## [v4.7.2](https://github.com/yuki777/review-team/compare/v4.7.1...v4.7.2) - 2026-11-20

- macOS でテストが実機の launchd の登録に触れないようにする by @yuki777 in https://github.com/yuki777/review-team/pull/198
- 古い commit への Approve が残っている PR の通知は、再 Approve を求める本文にする by @yuki777 in https://github.com/yuki777/review-team/pull/201
- fix: リマインダーの通知のタイトルも Review Team (Nh) にする by @yuki777 in https://github.com/yuki777/review-team/pull/202

## [v4.7.1](https://github.com/yuki777/review-team/compare/v4.7.0...v4.7.1) - 2026-11-20

- 通知のサブタイトルを owner/repo#123 から repo#123 にして、リポジトリ名が見切れないようにする by @yuki777 in https://github.com/yuki777/review-team/pull/195

## [v4.7.0](https://github.com/yuki777/review-team/compare/v4.6.2...v4.7.0) - 2026-11-19

- agy（Antigravity CLI）のレビュアー対応を戻し、Gemini 4 Neon（neon）を使えるようにする by @yuki777 in https://github.com/yuki777/review-team/pull/189

**新しい機能**: レビュアーに Gemini 4 Neon を加えられるようになりました。`rt --team` のメンバー `neon`、`--reviewer agy:gemini-4-neon:xhigh`、設定ファイルの `reviewers`（`{ "cli": "agy", "model": "gemini-4-neon", "effort": "xhigh" }`）で指定します。既定のレビュアーは変わらないので、指定しなければ動作は今までと同じです。

- Antigravity CLI（`agy`。1.5.12 で確かめた）と、そのログイン、Neon を使える契約が要ります。effort は low / medium / high / xhigh で、max はありません。
- Neon を使うと、レビュー対象のコードとクローンの内容は Google にも送られます。
- agy には OS のサンドボックスがありません。書き込みとコマンド実行は、スキルが実行のたびに渡すエージェント定義で止めています。agy は利用者のふだんの設定（MCP・ルール）のまま動きます。
- agy はクローンをファイル単位で読めますが、一覧と検索はできません。そのぶん時間がかかります（小さな差分の xhigh で約9分でした）。

## [v4.6.2](https://github.com/yuki777/review-team/compare/v4.6.1...v4.6.2) - 2026-11-19

- 同梱の既定値ファイルを config/reviewers.json から config/default.json に改名する by @yuki777 in https://github.com/yuki777/review-team/pull/186

**動作の変更**: スキル同梱の既定値のファイル名が `config/reviewers.json` から `config/default.json` に変わりました（中身は同じ）。同梱の `config/reviewers.json` を直接書き換えていた場合は読まれなくなるので、`${XDG_CONFIG_HOME:-~/.config}/review-team/config.json` の `reviewers` に書いてください。それ以外は何もする必要はありません。

## [v4.6.1](https://github.com/yuki777/review-team/compare/v4.6.0...v4.6.1) - 2026-11-19

- 設定ファイルの名前を rt.json から config.json に変える by @yuki777 in https://github.com/yuki777/review-team/pull/183

**動作の変更**: 利用者の設定ファイルの名前が `rt.json` から `config.json`（`${XDG_CONFIG_HOME:-~/.config}/review-team/config.json`）に変わりました。v4.6.0 で `rt.json` を作っていた場合は、`config.json` に名前を変えてください。`rt.json` は読まれなくなり、置いたままだとスキルの既定値で動きます。書けるキーと優先順位は変わりません。

## [v4.6.0](https://github.com/yuki777/review-team/compare/v4.5.0...v4.6.0) - 2026-11-19

- ユーザーの設定ファイル（rt.json）で既定のレビュアーと --loop の対象・間隔を変えられるようにする by @yuki777 in https://github.com/yuki777/review-team/pull/180

**新しい機能**: `${XDG_CONFIG_HOME:-~/.config}/review-team/rt.json` に、既定のレビュアー（`reviewers`）と `rt --loop` の対象・間隔（`loop.org` か `loop.repos`、`loop.interval`）を書けるようになりました。コマンドの指定が設定ファイルより優先されます。対象を書いておけば `rt --loop` だけで起動できます。書き方は README の「設定ファイル」を参照してください。ファイルが無ければ、動作は今までと変わりません。

## [v4.5.0](https://github.com/yuki777/review-team/compare/v4.4.0...v4.5.0) - 2026-11-18

- Codex のレビュアーを GPT 6.2 Astra・GPT 6.2 Sol にする by @yuki777 in https://github.com/yuki777/review-team/pull/177

**動作の変更**: 既定のレビュアーが Claude Fable 5.2・GPT 6 Astra から Claude Fable 5.2・GPT 6.2 Astra（effort はどちらも xhigh のまま）になりました。`--team` の `astra` は GPT 6.2 Astra（`gpt-6.2-astra`）、`sol` は GPT 6.2 Sol（`gpt-6.2-sol`）を指します。どちらも Codex CLI 0.166.0 以降が必要です。古いと Codex のレビュアーが `model_unavailable` で失敗し、Claude だけのレビューになるので、先に Codex CLI を更新してください。`rt --team` からは `gpt-6-astra`・`gpt-6.1-sol` を選べなくなりました（`/review-team` を直接呼ぶときは `--reviewer codex:gpt-6-astra:xhigh` のように指定できます）。登録済みのウォッチは、登録時のレビュアーのまま再レビューします。

## [v4.4.0](https://github.com/yuki777/review-team/compare/v4.3.0...v4.4.0) - 2026-11-17

- Approve できる状態になった PR を OS 通知で知らせ、リマインドする by @yuki777 in https://github.com/yuki777/review-team/pull/174

**動作の変更**: `watch-pr.mjs record` に `--act-on <Act On の件数>` が必須になりました（SKILL.md の手順は対応済みです）。macOS に terminal-notifier.app があると、Act On が0件のレビューを投稿した PR が Approve できる状態になったときに OS の通知を出し、1・2・4・8…時間後にリマインドします。使うには `brew install terminal-notifier` のあと、README の手順で一度だけ通知を許可してください。terminal-notifier.app が無ければ通知は出ません。

## [v4.3.0](https://github.com/yuki777/review-team/compare/v4.2.1...v4.3.0) - 2026-11-13

- 既定の主担当を Opus 5.5 xhigh、既定のレビュアーを Fable 5.2 xhigh と GPT 6 Astra xhigh にする by @yuki777 in https://github.com/yuki777/review-team/pull/171

**動作の変更**: 既定のレビュアーが Claude Opus 5.5・GPT 6 Astra から Claude Fable 5.2・GPT 6 Astra（effort はどちらも xhigh）になりました。従来の2人にするには `--team opus:xhigh-astra:xhigh` を付けてください。rt（--loop を含む）とウォッチの再レビューの主担当は、claude の既定モデル（`model` 設定や `ANTHROPIC_MODEL`）ではなく Opus 5.5 で動きます。登録済みのウォッチは、登録時のレビュアーのまま再レビューします。

## [v4.2.1](https://github.com/yuki777/review-team/compare/v4.2.0...v4.2.1) - 2026-11-12

- macOS の bash 3.2 で rt が unbound variable で落ちるのを直す by @yuki777 in https://github.com/yuki777/review-team/pull/168

## [v4.2.0](https://github.com/yuki777/review-team/compare/v4.1.0...v4.2.0) - 2026-11-12

- PR ウォッチの既定期限を6時間から12時間にする by @yuki777 in https://github.com/yuki777/review-team/pull/166

**動作の変更**: `--watch`（rt と rt --loop）で登録した PR のウォッチが、6時間ではなく12時間で外れるようになりました。登録済みのウォッチの期限は変わりません。

## [v4.1.0](https://github.com/yuki777/review-team/compare/v4.0.1...v4.1.0) - 2026-11-12

- rt --loop の --interval 既定値を15分から10分にする by @yuki777 in https://github.com/yuki777/review-team/pull/162

**動作の変更**: `rt --loop` で `--interval` を省略したときの待ち時間が15分から10分になりました。従来どおりにしたいときは `--interval 15` を付けてください。

## [v4.0.1](https://github.com/yuki777/review-team/compare/v4.0.0...v4.0.1) - 2026-11-11

- rt の実行時に最新リリースを確かめ、版が違えば警告する by @yuki777 in https://github.com/yuki777/review-team/pull/159

## [v4.0.0](https://github.com/yuki777/review-team/compare/v3.1.1...v4.0.0) - 2026-11-11

- --repo を owner/name 形式にし、--org と排他にする by @yuki777 in https://github.com/yuki777/review-team/pull/156

**破壊的変更**: `--repo` は `owner/name` 形式だけを受け付け、`--org` とは一緒に使えなくなりました。`rt --loop --org X --repo A` は `rt --loop --repo X/A` に書き換えてください。`scan-prs.mjs install` で launchd に登録している場合は、新しい形で登録し直してください。

## [v3.1.1](https://github.com/yuki777/review-team/compare/v3.1.0...v3.1.1) - 2026-11-11

- pr1 を削除する by @yuki777 in https://github.com/yuki777/review-team/pull/153
- README に「ループでレビュー」の節を足す by @yuki777 in https://github.com/yuki777/review-team/pull/155

## [v3.1.0](https://github.com/yuki777/review-team/compare/v3.0.3...v3.1.0) - 2026-11-11

- LLM起動前にPR単位のロックを取り、同じheadの重複レビューを防ぐ by @yuki777 in https://github.com/yuki777/review-team/pull/151

## [v3.0.3](https://github.com/yuki777/review-team/compare/v3.0.2...v3.0.3) - 2026-11-11

- pr1 スクリプトを追加する by @yuki777 in https://github.com/yuki777/review-team/pull/149

## [v3.0.2](https://github.com/yuki777/review-team/compare/v3.0.1...v3.0.2) - 2026-11-10

- --team の fable を Claude Fable 5.2（claude-fable-5-2）に更新 by @yuki777 in https://github.com/yuki777/review-team/pull/146

## [v3.0.1](https://github.com/yuki777/review-team/compare/v3.0.0...v3.0.1) - 2026-11-06

- rt --help を man 風にし、各オプションで何が起こるかを説明する by @yuki777 in https://github.com/yuki777/review-team/pull/144

## [v3.0.0](https://github.com/yuki777/review-team/compare/v2.0.0...v3.0.0) - 2026-11-06

- レビュアーを Claude と Codex だけにし、Grok と agy の対応を削除する by @yuki777 in https://github.com/yuki777/review-team/pull/142

## [v2.0.0](https://github.com/yuki777/review-team/compare/v1.0.0...v2.0.0) - 2026-11-06

- Revise README for clarity and command instructions by @yuki777 in https://github.com/yuki777/review-team/pull/136
- Act On のみの投稿をスキルの既定にし、--with-consider に統一する by @yuki777 in https://github.com/yuki777/review-team/pull/138

## [v1.0.0](https://github.com/yuki777/review-team/compare/v0.1.42...v1.0.0) - 2026-11-06

- ラッパーコマンド scripts/review-team を scripts/rt に改名する by @yuki777 in https://github.com/yuki777/review-team/pull/134

## [v0.1.42](https://github.com/yuki777/review-team/compare/v0.1.41...v0.1.42) - 2026-11-06

- review-team コマンドで --act-on-only を既定にし、--with-consider を足す by @yuki777 in https://github.com/yuki777/review-team/pull/132

## [v0.1.41](https://github.com/yuki777/review-team/compare/v0.1.40...v0.1.41) - 2026-11-06

- 既定のレビュアーを Opus 5.5 xhigh と GPT 6 Astra xhigh の2人にする by @yuki777 in https://github.com/yuki777/review-team/pull/130

## [v0.1.40](https://github.com/yuki777/review-team/compare/v0.1.39...v0.1.40) - 2026-11-02

- README の使い方を /review-team と review-team コマンドの2つに絞って短くする by @yuki777 in https://github.com/yuki777/review-team/pull/128

## [v0.1.39](https://github.com/yuki777/review-team/compare/v0.1.38...v0.1.39) - 2026-11-02

- README の scan の説明を review-team --loop に寄せ、launchd の手順を消す by @yuki777 in https://github.com/yuki777/review-team/pull/125

## [v0.1.38](https://github.com/yuki777/review-team/compare/v0.1.37...v0.1.38) - 2026-11-02

- review-team に --loop を追加し、scan を前面で繰り返せるようにする by @yuki777 in https://github.com/yuki777/review-team/pull/122

## [v0.1.37](https://github.com/yuki777/review-team/compare/v0.1.36...v0.1.37) - 2026-11-02

- scan で Renovate が作成した PR を対象から除く by @yuki777 in https://github.com/yuki777/review-team/pull/119

## [v0.1.36](https://github.com/yuki777/review-team/compare/v0.1.35...v0.1.36) - 2026-11-02

- ログで PR URL の直後に「:」を付けず、クリックで開けるようにする by @yuki777 in https://github.com/yuki777/review-team/pull/116

## [v0.1.35](https://github.com/yuki777/review-team/compare/v0.1.34...v0.1.35) - 2026-10-29

- scan の出力の各行の先頭にローカル時刻を付ける by @yuki777 in https://github.com/yuki777/review-team/pull/114

## [v0.1.34](https://github.com/yuki777/review-team/compare/v0.1.33...v0.1.34) - 2026-10-29

- スキルのディレクトリがシンボリックリンクでも scan-prs.mjs と watch-pr.mjs が動くようにする by @yuki777 in https://github.com/yuki777/review-team/pull/112

## [v0.1.33](https://github.com/yuki777/review-team/compare/v0.1.32...v0.1.33) - 2026-10-29

- scan の最後に終了の時刻とレビュー・見送りの件数を出す by @yuki777 in https://github.com/yuki777/review-team/pull/110

## [v0.1.32](https://github.com/yuki777/review-team/compare/v0.1.31...v0.1.32) - 2026-10-29

- README の scan-prs の例を effort 付きのチームにする by @yuki777 in https://github.com/yuki777/review-team/pull/108

## [v0.1.31](https://github.com/yuki777/review-team/compare/v0.1.30...v0.1.31) - 2026-10-29

- ウォッチが解除・停止されたら、登録した対話のセッションで知らせる by @yuki777 in https://github.com/yuki777/review-team/pull/106

## [v0.1.30](https://github.com/yuki777/review-team/compare/v0.1.29...v0.1.30) - 2026-10-29

- review-team コマンドでメンバーごとに effort を指定できるようにする by @yuki777 in https://github.com/yuki777/review-team/pull/103

## [v0.1.29](https://github.com/yuki777/review-team/compare/v0.1.28...v0.1.29) - 2026-10-28

- /review-team の補完に引数ヒントを出す by @yuki777 in https://github.com/yuki777/review-team/pull/100

## [v0.1.28](https://github.com/yuki777/review-team/compare/v0.1.27...v0.1.28) - 2026-10-28

- 自分宛てのレビュー依頼が来た PR を毎時見つけて自動でレビューする by @yuki777 in https://github.com/yuki777/review-team/pull/97

## [v0.1.27](https://github.com/yuki777/review-team/compare/v0.1.26...v0.1.27) - 2026-10-28

- --act-on-only で PR には Act On の指摘だけを投稿する by @yuki777 in https://github.com/yuki777/review-team/pull/94

## [v0.1.26](https://github.com/yuki777/review-team/compare/v0.1.25...v0.1.26) - 2026-10-28

- 重大な不具合やセキュリティでないレアケースの指摘は分類を1つ下げる by @yuki777 in https://github.com/yuki777/review-team/pull/91

## [v0.1.25](https://github.com/yuki777/review-team/compare/v0.1.24...v0.1.25) - 2026-10-27

- 指摘を検出したモデルを Model の行で表示する by @yuki777 in https://github.com/yuki777/review-team/pull/88

## [v0.1.24](https://github.com/yuki777/review-team/compare/v0.1.23...v0.1.24) - 2026-10-23

- ウォッチをマージ・期限切れ・上限で自動で解除し、上限は最後の再レビューの直後に止める by @yuki777 in https://github.com/yuki777/review-team/pull/86

## [v0.1.23](https://github.com/yuki777/review-team/compare/v0.1.22...v0.1.23) - 2026-10-19

- review-team コマンドで版を表示する（USAGE と --version） by @yuki777 in https://github.com/yuki777/review-team/pull/83

## [v0.1.22](https://github.com/yuki777/review-team/compare/v0.1.21...v0.1.22) - 2026-10-19

- ウォッチの期限の既定を6時間にし、自動再レビューで外の状態を待たない決まりを足す by @yuki777 in https://github.com/yuki777/review-team/pull/80

## [v0.1.21](https://github.com/yuki777/review-team/compare/v0.1.20...v0.1.21) - 2026-10-19

- ウォッチの再レビュー中も head を見張り、進んだらリードを止める by @yuki777 in https://github.com/yuki777/review-team/pull/76

## [v0.1.20](https://github.com/yuki777/review-team/compare/v0.1.19...v0.1.20) - 2026-10-19

- runner: refs/pull/N/head が PR の head とずれていたら head のコミットを直接取る by @yuki777 in https://github.com/yuki777/review-team/pull/75

## [v0.1.19](https://github.com/yuki777/review-team/compare/v0.1.18...v0.1.19) - 2026-10-19

- PR に投稿する指摘に、検出したモデルを HTML コメントで残す by @yuki777 in https://github.com/yuki777/review-team/pull/70

## [v0.1.18](https://github.com/yuki777/review-team/compare/v0.1.17...v0.1.18) - 2026-10-19

- レビュアーの一部が失敗しても、2人以上成功すれば確かめずに判定へ進む by @yuki777 in https://github.com/yuki777/review-team/pull/67

## [v0.1.17](https://github.com/yuki777/review-team/compare/v0.1.16...v0.1.17) - 2026-10-19

- feat(review-team): ターミナルから起動するコマンド review-team を同梱する by @yuki777 in https://github.com/yuki777/review-team/pull/64

## [v0.1.16](https://github.com/yuki777/review-team/compare/v0.1.15...v0.1.16) - 2026-10-19

- feat(review-team): 自動再レビューの上限の既定を5回にする by @yuki777 in https://github.com/yuki777/review-team/pull/61

## [v0.1.15](https://github.com/yuki777/review-team/compare/v0.1.14...v0.1.15) - 2026-10-17

- feat(review-team): head が進んでも止まらずに新しい head の再レビューへつなぐ by @yuki777 in https://github.com/yuki777/review-team/pull/58

## [v0.1.14](https://github.com/yuki777/review-team/compare/v0.1.13...v0.1.14) - 2026-10-16

- docs(review-team): 再レビューで直ったと確かめた前回の指摘のスレッドを resolve する by @yuki777 in https://github.com/yuki777/review-team/pull/55

## [v0.1.13](https://github.com/yuki777/review-team/compare/v0.1.12...v0.1.13) - 2026-10-16

- 既定のレビュアーに agy:gemini-4-argon-high:high を追加する by @yuki777 in https://github.com/yuki777/review-team/pull/52

## [v0.1.12](https://github.com/yuki777/review-team/compare/v0.1.11...v0.1.12) - 2026-10-14

- docs(review-team): リードはキャッシュのコミットからコードを読む by @yuki777 in https://github.com/yuki777/review-team/pull/49

## [v0.1.11](https://github.com/yuki777/review-team/compare/v0.1.10...v0.1.11) - 2026-10-14

- docs(review-team): PR への投稿の総評に「確認した点」と、あれば「一次資料」を書く by @yuki777 in https://github.com/yuki777/review-team/pull/46

## [v0.1.10](https://github.com/yuki777/review-team/compare/v0.1.9...v0.1.10) - 2026-10-14

- runner: 進捗を stderr に書き、PR キャッシュのクローンを並行実行に耐えるようにする by @yuki777 in https://github.com/yuki777/review-team/pull/41
- feat(review-team): --watch で投稿した PR を見回り、新しい push を自動で再レビューする by @yuki777 in https://github.com/yuki777/review-team/pull/44

## [v0.1.9](https://github.com/yuki777/review-team/compare/v0.1.8...v0.1.9) - 2026-10-09

- feat(review-team): Grok を既定のレビュアーに戻す by @yuki777 in https://github.com/yuki777/review-team/pull/39

## [v0.1.8](https://github.com/yuki777/review-team/compare/v0.1.7...v0.1.8) - 2026-10-07

- feat(review-team): Antigravity CLI（agy）をレビュアーに追加し、Grok をふだんの設定のまま起動する by @yuki777 in https://github.com/yuki777/review-team/pull/36

## [v0.1.7](https://github.com/yuki777/review-team/compare/v0.1.6...v0.1.7) - 2026-10-07

- feat(review-team): 既定のレビュアーを Opus 5.5 と GPT 6.1 Sol にする by @yuki777 in https://github.com/yuki777/review-team/pull/33

## [v0.1.6](https://github.com/yuki777/review-team/compare/v0.1.5...v0.1.6) - 2026-10-07

- fix(review-team): レビュアーの本文を reviewer-<ID>.md に書き、CLAUDE.md と名前が重ならないようにする by @yuki777 in https://github.com/yuki777/review-team/pull/30

## [v0.1.5](https://github.com/yuki777/review-team/compare/v0.1.4...v0.1.5) - 2026-10-06

- docs(review-team): PR への投稿の総評から「未確認の範囲」の行を消す by @yuki777 in https://github.com/yuki777/review-team/pull/28
- test(review-team): reviewed.diff の残りの契約をテストする by @yuki777 in https://github.com/yuki777/review-team/pull/27

## [v0.1.4](https://github.com/yuki777/review-team/compare/v0.1.3...v0.1.4) - 2026-10-06

- fix(review-team): PR への投稿は常に COMMENT にし、event を選ぶ分岐をなくす by @yuki777 in https://github.com/yuki777/review-team/pull/23
- feat(review-team): 参照文書4つを upstream の英語の原文に戻す by @yuki777 in https://github.com/yuki777/review-team/pull/25
- feat(review-team): リード判定の統合と出力の形式を upstream の interrogate に合わせる by @yuki777 in https://github.com/yuki777/review-team/pull/26

## [v0.1.3](https://github.com/yuki777/review-team/compare/v0.1.2...v0.1.3) - 2026-10-06

- feat(review-team): --comment でレビュー結果を承認を待たずに PR へ投稿する by @yuki777 in https://github.com/yuki777/review-team/pull/18
- feat(review-team): 既定のレビュアーを Claude と Codex にし、Grok をオプションにする by @yuki777 in https://github.com/yuki777/review-team/pull/22
- fix(review-team): Grok が隔離環境に書き出す同梱 skill を ignore し、検査失敗の理由を示す by @yuki777 in https://github.com/yuki777/review-team/pull/19

## [v0.1.2](https://github.com/yuki777/review-team/compare/v0.1.1...v0.1.2) - 2026-10-05

- fix(review-team): 投稿手順の循環を解き、行の位置を一覧から選ばせる by @yuki777 in https://github.com/yuki777/review-team/pull/16

## [v0.1.1](https://github.com/yuki777/review-team/compare/v0.1.0...v0.1.1) - 2026-10-05

- feat(review-team): リードの判定を GitHub PR レビューとして投稿する by @yuki777 in https://github.com/yuki777/review-team/pull/7
- feat(review-team): review-team の版を記録して PR の総評に出し、tagpr でリリースする by @yuki777 in https://github.com/yuki777/review-team/pull/8

## [v0.1.0](https://github.com/yuki777/review-team/commits/v0.1.0) - 2026-10-03

- feat(review-team): 複数のCLI・モデルで独立レビューするスキルを追加 by @yuki777 in https://github.com/yuki777/review-team/pull/3
- docs: インストールを npx skills add にし、READMEを使い方中心に簡潔化 by @yuki777 in https://github.com/yuki777/review-team/pull/4
- fix(review-team): 実運用の確認で見つかった不具合を直す by @yuki777 in https://github.com/yuki777/review-team/pull/5
- feat(review-team): --pr でPRのリポジトリをキャッシュしてレビューする by @yuki777 in https://github.com/yuki777/review-team/pull/6
