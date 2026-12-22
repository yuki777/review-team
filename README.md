# review-team

同じ変更を、Claude Code・Codex・Grok・Antigravity の CLI で動かす複数のモデルに独立してレビューさせ、主担当の AI が全指摘を根拠付きで判定するスキルです。コードは変更しません。

pstack の [interrogate](https://github.com/cursor/plugins/tree/main/pstack/skills/interrogate) をもとにしています。pstack のインストールは不要です。

## 必要なもの

- Node.js 22 以降、macOS または Linux
- 使うレビュアーの CLI と、それぞれのログイン。既定は `claude`・`codex`（GPT 6.3 Astra には Codex CLI 0.177.0 以降、GPT 6.2 Sol には 0.166.0 以降が必要）
- Grok 4.7 を加える場合は `grok`（2.0.21 で確認）にログインし、`grok models` に `grok-4.7` があることを確認してください。レビュー資料や参照したコードは Grok のサービスに送られます。Grok の `minimal` サンドボックスに、参照用クローンがあれば読み取り権限を追加します。macOS では Command Line Tools のインストール要求を防ぐため、Grok 内部からの `git` 呼び出しは失敗するようにしています。参照用クローンの作成や他のレビュアーには影響しません。Grok 自身の設定なども読み取れます。レビュー資料が `~/.grok/sessions` に残ることがあります。
- Gemini 4 Neon を加える場合は `agy`（Antigravity CLI。1.5.12 で確かめた）と、Neon を使える契約。`agy models` に `gemini-4-neon-*` が出なければ、agy を更新してください。agy には OS のサンドボックスが無く、書き込みとコマンド実行はスキルが渡すエージェント定義で止めています。agy はクローンをファイル単位で読めますが、一覧と検索はできません。agy 1.5.31 は `.git` の中を読むときにも承認を求め、headless では自動で拒否されてレビューが空で終わるので、スキルはそのクローンだけを読める許可を、その実行限りの設定（`--settings`）で渡します。ふだんの settings.json は変えません。レビュー対象のコードは Google にも送られます

## インストール

```sh
npx skills add yuki777/review-team -g -a claude-code -a codex -y
```

`~/.agents/skills/review-team` に入り、`~/.claude/skills/review-team` からリンクされます。

## 更新

```sh
npx skills update review-team -g
```

## アンインストール

```sh
npx skills remove review-team -g
```

## 使い方

## Claude Code / Codex から（`/review-team`）

レビューしたいリポジトリで、スキル名を付けて頼みます（Codex では `$review-team`）。

```
/review-team <PR-URL>
```

主担当の AI が、変更の意図と差分をまとめ、レビュアー全員に同じ資料と対象コミットの読み取り専用クローンを渡して並列にレビューさせ、全指摘の根拠を確かめて次の4つに分類して報告します。

| 分類 | 意味 |
| --- | --- |
| Act On（要対応） | 修正すべき具体的な問題 |
| Consider（要検討） | 妥当だが、対応する価値とコストを検討する必要がある |
| Noted（参考） | 妥当だが、今は対応不要 |
| Dismissed（却下） | 誤検知・前提違い・好みの差。却下の理由も残す |

| 引数・オプション | 内容 |
| --- | --- |
| `<PR-URL>` / PR 番号 / ブランチ名 | レビューする対象。省略すると、現在のブランチと既定ブランチの差分 |
| `--comment` | プレビューの承認を待たずに PR へ投稿する（Act On をインラインコメントと総評に。Noted と Dismissed は投稿せず、Consider も `--with-consider` が無ければ投稿しない）。付けなくても、レビュー後に「PR にコメントして」と頼めばプレビューを見せてから投稿する |
| `--with-consider` | Consider も PR に投稿する（既定は Act On だけ） |
| `--timeout <秒>` | レビュアーごとの制限時間（既定 1200 秒、最大 3600 秒）。ウォッチの再レビューでも、PR ごとに登録時の制限時間を引き継ぐ |
| `--watch` | 投稿後も PR を見回り、push のたびに自動で再レビューして投稿する（1分ごとの見回りを launchd に登録。PR のマージかクローズ、12時間、再レビュー5回のどれかで解除） |
| `--reviewer <cli>:<model>:<effort>` | レビュアーを指定する（1人につき1つ。既定の一覧を丸ごと置き換える）。`cli` は `claude` / `codex` / `grok` / `agy` |
| 言葉での指定 | 「Sol も加えて」「Claude は effort max で」「制限時間30分で」「コミット abc123 の状態で」なども、主担当がオプションに変換する |

既定のレビュアーは Claude Fable 5.2・Codex GPT 6.3 Astra（effort はどちらも xhigh）で、スキル同梱の [config/default.json](skills/review-team/config/default.json) にあります。自分用の既定に変えるには、下の[設定ファイル](#設定ファイル)に書きます。

## コマンドで（`rt`）

同梱の `scripts/rt` は、どのディレクトリから実行しても、状態ディレクトリ（`${XDG_STATE_HOME:-~/.local/state}/review-team`）で claude を起動して `/review-team --comment --watch <PR-URL>` を実行するコマンドです。つまり、プレビューの承認を待たずに PR へ Act On の指摘を投稿し、以後の push も、落ち着いてから自動で再レビューします（見回りの登録と解除の条件は上の `--watch`）。主担当の claude は Opus 5.6（`claude-opus-5-6`）・effort xhigh で動きます。ウォッチの再レビューの主担当も、どこから登録したウォッチでも Opus 5.6 です（effort は登録時の値）。`/review-team` を直接呼んだときは、そのセッションのモデルが主担当になります。PATH の通ったディレクトリにリンクを張って使います。
### rtスクリプトをInstall(初回だけ)
```sh
mkdir -p ~/.local/bin && ln -s ~/.agents/skills/review-team/scripts/rt ~/.local/bin/rt
```
### rtスクリプトでreview-teamを実行する
```
rt <PR-URL>
rt --team neon:xhigh-grok:xhigh <PR-URL>
```

各オプションの詳しい説明・メンバーの一覧・例は `rt --help` で見られます。

rt は起動のたび（`--loop` では scan のたび）に GitHub の最新リリースを確かめ、手元の版と違えば標準エラーに警告を1行出します（止まりはしません）。`npx skills update review-team -g`（git のチェックアウトなら `git pull`）で更新してください。

| 引数・オプション | 付けると何が起こるか |
| --- | --- |
| `<PR-URL>` | その PR をレビューして投稿し、以後の push も自動で再レビューする |
| `--team <TEAM>` | レビュアーを、既定（設定ファイルの `reviewers`、無ければスキル同梱の config/default.json）の代わりに TEAM の顔ぶれにする。TEAM はメンバー名の `-` つなぎ（例: `opus-sol`、`opus:max-sol:xhigh`）。メンバーは `opus` `fable` `sol` `astra` `neon` `grok`、`:<effort>` を省くと high。一覧と使える effort は `rt --help` |
| `--with-consider` | Act On に加えて Consider も PR に投稿する（付けないと Act On だけ） |
| `--force` | head がレビュー済みでも、もう一度レビューして投稿する（実行中のレビューがあれば、付けても見送る） |
| `--print` | 対話画面を出さずに `claude -p` で動かし、レビューと投稿が終わるまで待ってから戻る（launchd などから呼ぶとき用） |
| `--loop` | PR を1件指定する代わりに、自分にレビュー依頼が来ている PR を探してレビューする scan を繰り返す。scan が終わるたびに `--interval` 分待つ。Ctrl-C で止まる。`--org` か `--repo` のどちらか一方が必要（設定ファイルの `loop` に書いてあれば省ける） |
| `--org <組織>` | `--loop` で、この組織の全リポジトリを探す |
| `--repo <owner/name>` | `--loop` で、このリポジトリだけを探す（複数回指定でき、別の組織のリポジトリも混ぜられる） |
| `--interval <分>` | `--loop` で scan と scan の間に待つ分（省略すると、設定ファイルの `loop.interval`、それも無ければ 5） |
| `-h`, `--help` / `--version` | ヘルプ / 版を出して終わる |

`rt` は claude を起動する前に GitHub で PR の head を確かめ、同じ PR のレビュー（別の `rt`・`--loop`・ウォッチの再レビュー）が実行中のときと、head がレビュー済み（投稿まで終えた commit と同じ）のときは、claude を起動せずに終了ステータス 0 で見送ります。レビュー中の PR は、投稿を終えるか claude が終わるまで、ほかのレビューから見送られます。GitHub に問い合わせられないときは、claude を起動せずに終了ステータス 2 で終わります。

### ループでレビュー

`rt --loop` は、PR を1件ずつ指定する代わりに、自分にレビュー依頼が来ている PR を探してレビューし、それを繰り返します。端末を開いたまま動かしておけば、依頼が来た PR が順にレビューされて投稿されます。

```
rt --loop --repo <組織>/<リポジトリ> --repo <組織>/<別のリポジトリ>
rt --loop --org <組織> --team fable:max-astra:xhigh
```

- **探す PR**: 自分にレビュー依頼が来ている（`user-review-requested:@me`）open で draft でない PR。`--repo <owner/name>` を付けると、そのリポジトリだけを探す（複数回指定できる）。`--org <組織>` を付けると、その組織の全リポジトリを探す。`--org` と `--repo` は一緒には使えない（GitHub の検索では `org:` と `repo:` が絞り込みでなく和集合になるため）。Renovate（renovate[bot]）が作った PR とアーカイブ済みのリポジトリは対象にしない。ほかの bot などが作った PR も対象から外すには、[設定ファイル](#設定ファイル)の `excludeAuthors` にその作成者を書く。
- **進み方**: 1回の探索（scan）の中で、レビューできる PR を1件ずつ順に `rt --print` でレビューして投稿する。1件レビューするたびに探し直すので、待っている間に CI が赤くなった PR などは始めない。scan が終わったら `--interval` 分（既定 5）待ち、また探す。
- **見送る PR**: コンフリクトがある、または GitHub が mergeable を計算中。CI が失敗、または実行中。ウォッチ中（最初のレビューのあとの push はウォッチの再レビューが担当する）。同じ PR のレビュー（別の `rt`・ウォッチの再レビュー）が実行中。head がレビュー済み（投稿まで終えた commit と同じ）。
- **失敗したとき**: 投稿まで終わらなかった head は、次の scan で1回だけやり直す。それも失敗したら、新しい push があるまで見送る。1件のレビューは90分で打ち切る。
- **重なり**: scan 全体にロックがあるので、`rt --loop` を2つ動かしても scan は重ならない。レビューできる PR が無い回は GitHub の検索だけで終わり、claude は起動しない。
- **止め方**: Ctrl-C。実行中のレビューも一緒に止まり、その head は次に起動したときにやり直す。
- **ログ**: 探索の結果（見送った理由など）は端末に出る。各レビューの出力は `${XDG_STATE_HOME:-~/.local/state}/review-team/scan/logs/` に PR ごとに残る。

各 scan の開始時に、主担当とレビュアーの使用予定を `CLI:モデル:effort` の形式で表示します。対象が0件の回も表示します。各 scan の開始時に `claude auth status --json` で契約を確認し、主担当と Claude のレビュアーを Team なら `claude-team:`、Personal なら `claude:` で表示します。判定できない場合も `claude:` のまま巡回を続けます。`--team` を省略した場合、実際のレビューでは PR ごとに設定を読み直します。

`--team`・`--with-consider` は、見つけた PR のレビューにそのまま渡されます。`--org`・`--repo`・`--interval` は `--loop` と一緒のときだけ使えます。

### Approve できる PR の通知（macOS）

review-team のレビューは常にコメントとして投稿され、Approve は人が GitHub で行います。投稿したレビューの Act On が0件で、PR が Approve できる状態になったら、1分ごとの見回りが [terminal-notifier](https://github.com/julienXX/terminal-notifier) で OS の通知を出します。通知をクリックすると PR が開きます。`rt`（`--loop` を含む）と `--watch` で投稿した PR が対象です。

- **通知する条件**（すべて満たしたとき）: PR が open で draft でない。head がレビューした commit のまま（ウォッチ中に差分が同じ push があったときは、その head も同じとみなす）。CI が通っている（CI が無ければ通っているとみなす。実行中なら通るまで待つ）。コンフリクトが無い。未解決のレビュースレッドが無い（誰のスレッドでも。`--with-consider` で投稿した Consider のスレッドも含む）。その head に自分の Approve も Request changes も無い。自分が作成した PR は通知しない。
- **リマインダー**: 最初の通知（`Review Team (0h)`）から 1・2・4・8…時間の時点で、条件を確かめ直して `Review Team (1h)` のように通知する。条件が欠けていた回は見送り、次の時刻でまた確かめる。Mac がスリープしていて時刻を過ぎたときは、起きたあとに1回だけ通知する。
- **本文**: ふつうは「Act On なし、CI 成功。Approve できます」、リマインダーは「Approve 忘れがあります」。自分の Approve / Request changes のうちいちばん新しいものが、レビューした commit より前の commit への Approve のときは、「Approve 後に push がありました。変更を確認して、もう一度 Approve してください」、リマインダーは「Approve 後の push が未承認です。変更を確認して、もう一度 Approve してください」になる。push で古い Approve を取り消す設定のリポジトリでは、取り消された Approve は数えないので、ふつうの本文になる。通知する条件と終わる条件は、どちらの本文でも同じ。
- **終わる条件**: PR のマージかクローズ。その head への自分の Approve か Request changes。条件がそろわないまま7日たったとき。新しい push があると止まり、新しい head のレビューが Act On 0件で投稿されたら最初から通知する。手で止めるには `node ~/.agents/skills/review-team/scripts/watch-pr.mjs remove <PR-URL>`。
- **オン・オフ**: terminal-notifier.app が `/Applications/terminal-notifier.app` か `$(brew --prefix terminal-notifier)/terminal-notifier.app` にあれば通知し、どちらにも無ければ通知しない（エラーにもならない）。オプションや環境変数はない。

準備は次の2つです。Homebrew で入れた terminal-notifier は、コマンド名で直接実行すると通知の許可を取れずに失敗することがあるので（[terminal-notifier #328](https://github.com/julienXX/terminal-notifier/issues/328)）、最初に一度、アプリとして起動して通知を許可します。review-team も同じ `open -n` の形で起動します。

```sh
brew install terminal-notifier
open -n "$(brew --prefix terminal-notifier)/terminal-notifier.app" --args -title 'Review Team' -message '通知のテスト'
```

2行目で macOS が通知の許可を尋ねたら許可します。通知が出れば準備は終わりです。

### 別のアカウントで使う

Claude Code は、環境変数 `CLAUDE_CONFIG_DIR` で設定ディレクトリを変えると、ログインするアカウントもそのディレクトリのものになります（[Log in with multiple accounts](https://code.claude.com/docs/en/authentication)）。個人用と仕事用のようにアカウントを分けているときは、使いたいほうのディレクトリを `rt` の前に付けます。

```sh
CLAUDE_CONFIG_DIR="$HOME/.claude-work" rt <PR-URL>
```

- **効く範囲**: 主担当と claude のレビュアーが、そのディレクトリのアカウントで動く。`rt --loop` に付けると、見つけた PR のレビューにも効く。`/review-team` を直接呼ぶときは、`CLAUDE_CONFIG_DIR` を付けて起動した claude のセッションから呼ぶ。codex・grok・agy のレビュアーは、それぞれの CLI のログインのままで変わらない。
- **PR 総評での表示**: PR レビュー時に `claude auth status --json` で契約を確認し、総評末尾で Claude Code の主担当とレビュアーのモデル名に Personal（Free・Pro・Max）なら `claude:`、Team なら `claude-team:` を付ける。たとえば主担当は `claude:claude-opus-5-6:xhigh` または `claude-team:claude-opus-5-6:xhigh` になる。判定できなければ主担当はモデル名から、レビュアーは `claude:` から書き始める。認証結果から記録するのは表示名だけで、設定の CLI 名は `claude` のまま。
- **ウォッチの再レビュー**: 登録したときの `CLAUDE_CONFIG_DIR` を PR ごとに覚え、再レビューも同じアカウントで動かす。付けずに登録した PR は、既定のディレクトリ（`~/.claude`）のまま。登録済みの PR では変わらないので、変えるには `node ~/.agents/skills/review-team/scripts/watch-pr.mjs remove <PR-URL>` で外してから `rt` をやり直す（head がレビュー済みなら `--force` を付ける）。
- **スキルの置き場所**: 設定ディレクトリを変えると、個人用スキルもそのディレクトリの `skills/` から探すようになり、`~/.claude/skills/` のものは見えない（claude 2.1.340 で確かめた）。そこにも review-team へのリンクを張っておく。

```sh
mkdir -p ~/.claude-work/skills && ln -s ~/.agents/skills/review-team ~/.claude-work/skills/review-team
```

## 設定ファイル

`${XDG_CONFIG_HOME:-~/.config}/review-team/config.json` に、自分用の既定値を書けます。スキルの外にあるので、スキルを更新しても消えません。ファイルが無ければ、スキルの既定値のまま動きます。

```json
{
  "reviewers": [
    { "cli": "claude", "model": "claude-opus-5-6", "effort": "max" },
    { "cli": "codex", "model": "gpt-6.2-sol", "effort": "xhigh" }
  ],
  "loop": {
    "repos": ["OWNER/REPO", "OTHER/REPO"],
    "interval": 30
  },
  "excludeAuthors": ["example-renovate[bot]"]
}
```

| キー | 内容 |
| --- | --- |
| `reviewers` | 既定のレビュアー。形はスキル同梱の [config/default.json](skills/review-team/config/default.json) の `reviewers` と同じで、`cli` は `claude` / `codex` / `grok` / `agy`、`effort` を省くと high。`rt` にも `/review-team` にも効く |
| `loop.org` | `rt --loop` で探す組織。`loop.repos` と一緒には書けない |
| `loop.repos` | `rt --loop` で探すリポジトリ（`owner/name` の配列） |
| `loop.interval` | `rt --loop` で scan と scan の間に待つ分（1以上の整数） |
| `hooks.afterClone` | レビュー用クローンの準備に使う実行ファイルのパス（任意） |
| `excludeAuthors` | `rt --loop`（scan）で対象にしない PR の作成者（GitHub のログイン名の配列）。bot は `名前[bot]` か `app/名前` と書く。Renovate（renovate[bot]）は書かなくても対象にしない |

- **優先順位**: コマンドの指定、設定ファイル、スキルの既定値の順。`--reviewer`（`rt` では `--team`）を付けると `reviewers` は使わず、`rt --loop` に `--org` か `--repo` を付けると `loop.org` と `loop.repos` はどちらも使わない。`loop` に対象を書いておけば、`rt --loop` だけで起動できる。`excludeAuthors` はコマンドでは指定できず、設定ファイルにだけ書ける。
- **効くタイミング**: `reviewers` はレビューのたびに読むので、`rt --loop` を動かしたままでも次のレビューから変わる。`loop` は `rt --loop` の起動時に1回だけ読むので、変えたら起動し直す。`excludeAuthors` は scan が PR を探すたびに読むので、`rt --loop` を動かしたままでも次の scan から変わる。ウォッチ中の PR の再レビューは、登録したときのレビュアーのまま変わらない。
- **誤りがあるとき**: JSON として読めない、上の表に無いキーがある、値の形が違うときは、レビューを始めずにエラーで終わる（`rt` は claude を起動せずに終了ステータス 1。`--team` や `--org` で使わない項目の誤りでも止まる）。`effort` がそのモデルで使える値かは確かめないので、使えない値はそのレビュアーの失敗になる。いまの既定のレビュアーは `node ~/.agents/skills/review-team/scripts/run-reviewers.mjs --list-reviewers` で確かめられる。
- **書けないもの**: 主担当のモデル（`rt` では Opus 5.6 に固定）、`--with-consider`、ウォッチの期限などは、設定ファイルでは変えられない。launchd に登録する `scan-prs.mjs install` も `loop` を読まない（`excludeAuthors` は scan のたびに読むので、launchd に登録した scan にも効く）。
- **`XDG_CONFIG_HOME`**: launchd や cron に登録する定期実行にも引き継ぐ。`scan-prs.mjs install` で登録済みの scan に反映するには、もう一度 `install` する。

### レビュー用クローンに依存ライブラリを用意する

`vendor/` や `node_modules/` の実装をレビューで参照したい場合は、利用者の `config.json` に次の設定を追加します。

```json
{
  "hooks": {
    "afterClone": "~/.config/review-team/after-clone.sh"
  }
}
```

`--pr` と `--repo` では、対象コミットのチェックアウト後に、レビュー用クローンのルートで実行ファイルを引数なしで1回起動します。終了後にクローン全体から書き込み権限を外し、全レビュアーに渡します。キャッシュや手元の作業ツリーでは実行しません。未設定の場合や資料だけのレビューでは何もしません。

- リポジトリの外に置いた信頼できるファイルに実行権限を付けてください。絶対パスのほか、`~/`、`$HOME/`、`${HOME}/` で始まるパスも使えます。先頭のこの部分だけを利用者のホームディレクトリに置き換えます。シェルは使わず、パスの途中にある変数やコマンドは展開しません。相対パスの `XDG_CONFIG_HOME` は無視し、`~/.config` を使います。
- フックは起動元の環境変数と権限を引き継ぎます。処理はフック内で完了させ、必要に応じて制限時間を設けてください。レビュアーの `--timeout` は適用されません。フックの実行中に runner が SIGINT、SIGTERM、SIGHUP を受け取ると、フックのプロセスグループを停止し、クローンを削除してレビューを中断します。
- 起動失敗や異常終了は警告し、途中まで生成したファイルも含めてレビューを続けます。`manifest.json` の `hooks.afterClone` に `status`（`ok` / `error`）、`durationMs`、終了時の `exitCode` と `signal`、または起動失敗時の `error` を記録します。標準出力と標準エラーは破棄します。

たとえば、フックから使い捨てのコンテナを起動し、その中で次の処理を実行します。どの依存関係を準備するかはフック側で判断します。

```sh
set -e
if [ -f composer.lock ]; then
  composer install --no-scripts --no-plugins --no-interaction
fi
if [ -f package-lock.json ]; then
  npm ci --ignore-scripts --no-audit --no-fund
fi
```

**スクリプトを無効にしても、レビュー対象の設定や依存関係は信頼できません。** コンテナにはクローンだけをマウントし、ホストのホーム、SSH エージェント、Docker ソケット、認証用の環境変数は渡さないでください。ホストと同じ一般ユーザーの UID・GID で実行し、通信先は必要なレジストリに限定してください。

## リリース

[tagpr](https://github.com/Songmu/tagpr) が、main へのマージのたびにリリース用の PR を作り直します。その PR をマージすると、`skills/review-team/VERSION` の版でタグと GitHub Release が作られます。版は既定で patch が上がり、PR に `tagpr:minor` か `tagpr:major` のラベルを付けると上げ幅が変わります。VERSION を手で書き換える必要はありません。tagpr が PR を作れるよう、リポジトリの Settings > Actions > General > Workflow permissions で「Allow GitHub Actions to create and approve pull requests」を有効にしておきます。

レビューの記録（`manifest.json` の `reviewTeamVersion`）には、このリポジトリのチェックアウトから動かしたときは `git describe` の値（未コミットの変更があると `-dirty` が付く）、`npx skills` で入れたときは VERSION の値が入ります。

## ライセンス

MIT です。pstack interrogate から取り込んだ部分の著作権表示（Copyright (c) 2026 Lauren Tan）は [LICENSE.pstack](skills/review-team/LICENSE.pstack) に残しています。
