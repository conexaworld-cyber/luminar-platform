#!/usr/bin/env bash
# Instala somente fontes fixadas; não executa scripts ou hooks de terceiros.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$root"
mode="${1:-install}"
[[ $# -le 1 && ( "$mode" == install || "$mode" == --check ) ]] || { echo 'Uso: bash scripts/setup-agent-tooling.sh [--check]' >&2; exit 2; }
cache="$root/.luminar-agent-tools"
dest="$root/.agents/skills"
agents_pin='a9ef5575c0232ded3cc5fcdce09bc4cef249d1b5'
designer_pin='ae7242f56806e393bda858066082965c34db37ef'
fail() { printf '%s\n' "$*" >&2; exit 1; }
# Não escrever via links preexistentes em diretórios-pai.
for p in "$cache" "$root/.agents" "$dest"; do
  [[ ! -L "$p" ]] || fail "Diretório inesperadamente symlink: $p"
done
if [[ "$mode" == install ]]; then mkdir -p "$cache" "$dest"; fi
ensure_source() {
  local name="$1" url="$2" pin="$3" target="$cache/$1"
  [[ ! -L "$target" ]] || fail "Fonte é symlink: $target"
  if [[ ! -d "$target" ]]; then
    [[ "$mode" == install ]] || fail "Fonte ausente: $name"
    local temp
    temp="$(mktemp -d "$cache/.fetch-$name.XXXXXX")"
    git -C "$temp" init -q
    git -C "$temp" remote add origin "$url"
    git -C "$temp" -c core.hooksPath=/dev/null fetch --depth=1 origin "$pin"
    git -C "$temp" -c core.hooksPath=/dev/null checkout --detach -q FETCH_HEAD
    [[ "$(git -C "$temp" rev-parse HEAD)" == "$pin" ]] || fail "Commit inesperado: $name"
    mv -T "$temp" "$target"
  fi
  [[ -d "$target/.git" && "$(git -C "$target" rev-parse HEAD)" == "$pin" ]] || fail "Fonte diverge do pin: $name"
  [[ "$(git -C "$target" remote get-url origin)" == "$url" ]] || fail "Origem inesperada: $name"
  [[ -z "$(git -C "$target" status --porcelain --untracked-files=all)" ]] || fail "Fonte modificada: $name"
}
ensure_source agents https://github.com/conexaworld-cyber/agents.git "$agents_pin"
ensure_source designer-skill https://github.com/conexaworld-cyber/designer-skill.git "$designer_pin"
link_skill() {
  local relative="$1" name="$2" target="$cache/$1" link="$dest/$2"
  [[ -d "$target" && -f "$target/SKILL.md" ]] || fail "Skill ausente: $relative"
  [[ "$(realpath "$target")" == "$target" ]] || fail "Skill fora da fonte fixada: $relative"
  [[ -z "$(find "$target" -type l -print -quit)" ]] || fail "Skill contém symlink não revisado: $relative"
  if [[ -L "$link" ]]; then
    [[ "$(readlink "$link")" == "$target" ]] || fail "Colisão de skill: $name"
  elif [[ -e "$link" ]]; then fail "Skill já existente (preservada): $name"
  elif [[ "$mode" == install ]]; then ln -s "$target" "$link"
  else fail "Skill não instalada: $name"
  fi
  printf 'OK %s\n' "$name"
}
link_skill designer-skill/skills/designer-skill designer-skill
link_skill agents/plugins/javascript-typescript/skills/javascript-testing-patterns javascript-testing-patterns
link_skill agents/plugins/javascript-typescript/skills/typescript-advanced-types typescript-advanced-types
link_skill agents/plugins/developer-essentials/skills/code-review-excellence code-review-excellence
link_skill agents/plugins/developer-essentials/skills/e2e-testing-patterns e2e-testing-patterns
link_skill agents/plugins/developer-essentials/skills/sql-optimization-patterns sql-optimization-patterns
link_skill agents/plugins/security-scanning/skills/threat-mitigation-mapping threat-mitigation-mapping
printf '%s\n' 'Fontes e links verificados. Reinicie o host para descobrir skills; MCP e agentes nativos exigem verificação separada.'
