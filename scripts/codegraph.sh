#!/bin/sh
# CodeGraph só no ambiente cloud do Claude Code (threads do projeto).
# Localmente não faz nada: o servidor MCP só aparece como "falhou ao conectar".
#   codegraph.sh index  -> cria ou atualiza o índice em .codegraph/ (hook SessionStart)
#   codegraph.sh mcp    -> sobe o servidor MCP (usado pelo .mcp.json)
set -eu
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0

VERSION="1.6.7"
export CODEGRAPH_TELEMETRY=0
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/..}"
cg() { npx -y "@colbymchenry/codegraph@$VERSION" "$@"; }

case "${1:-}" in
  index)
    if [ -d .codegraph ]; then cg sync >/dev/null 2>&1 || cg index >/dev/null 2>&1
    else cg init --yes >/dev/null 2>&1; fi || echo "codegraph: falhou ao indexar" >&2
    ;;
  mcp)
    exec npx -y "@colbymchenry/codegraph@$VERSION" serve --mcp --no-telemetry
    ;;
  *) echo "uso: $0 index|mcp" >&2; exit 2 ;;
esac
