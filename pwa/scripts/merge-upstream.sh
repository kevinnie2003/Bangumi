#!/usr/bin/env bash
# 把指定的上游提交合并到当前分支; 已包含时不做任何事, 有冲突时失败退出
# 合并提交沿用 pwa/ 最近一次提交的作者身份
set -euo pipefail

upstream="$1"
if git merge-base --is-ancestor "$upstream" HEAD; then
  echo "已包含上游提交 ${upstream:0:8}"
  exit 0
fi

git config user.name "$(git log -1 --format=%an -- pwa)"
git config user.email "$(git log -1 --format=%ae -- pwa)"

if ! git merge --no-edit -m "chore: 合并上游 ${upstream:0:8}" "$upstream"; then
  echo "::error::与上游存在冲突, 需要手动合并:"
  git diff --name-only --diff-filter=U
  exit 1
fi
