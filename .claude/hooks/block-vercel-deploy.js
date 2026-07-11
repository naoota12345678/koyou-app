// PreToolUse(Bash) フック: CLIの vercel デプロイを止め、git push へ誘導する。
// stdin にフックJSONを受け取り、vercel のデプロイ系呼び出しだけ deny を返す。
// 確認系(vercel ls / whoami / inspect / env / logs / link / pull / dev 等)は通す。
// 背景: KY-013（ローカル .vercel が別アカウントを指し vercel --prod が誤爆）。
// jq非依存にするため node で実装（このリポジトリは Next.js で node が確実に在る）。

const SAFE = new Set([
  "ls", "list", "whoami", "inspect", "env", "projects", "project",
  "teams", "team", "domains", "domain", "logs", "log",
  "login", "logout", "link", "pull", "help", "dev",
  "--help", "-h", "--version", "-v",
]);

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let cmd = "";
  try {
    cmd = ((JSON.parse(input).tool_input || {}).command) || "";
  } catch (e) {
    process.exit(0); // 解析不能なら素通り
  }
  if (!cmd) process.exit(0);

  // 'vercel' という語の呼び出し位置を探す（vercel.json / myvercel は除外）
  const re = /(?:^|[^A-Za-z0-9_])vercel(?=\s|$)/g;
  let idx = -1, m;
  while ((m = re.exec(cmd)) !== null) idx = m.index + m[0].length;
  if (idx < 0) process.exit(0); // vercel コマンドではない

  // vercel 以降 → 複合コマンド区切りで切って先頭トークン
  const rest = cmd.slice(idx).split(/[;&|]/)[0].trim();
  const first = rest.split(/\s+/)[0] || "";

  if (SAFE.has(first)) process.exit(0); // 確認系は通す

  // デプロイ系（bare vercel / --prod 等フラグ始まり / deploy / その他）→ deny
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason:
        "本番デプロイは『git push origin master』で行ってください（roumu3737のVercelがGit連携で自動ビルドします）。" +
        "CLIの vercel デプロイはローカル .vercel が別アカウント(naoota)を指しており誤爆する恐れがあります(KY-013)。" +
        "確認系の vercel ls / whoami / inspect / env はそのまま使えます。どうしてもCLIで出す必要があるなら代表確認のうえ手動で。",
    },
  }));
  process.exit(0);
});
