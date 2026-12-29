#!/bin/sh
# Run in the repository on the host. Keep staged files and backups on the
# same filesystem as the read-only directory mount so replacement is atomic.
set -eu
cd "$(dirname "$0")/.."
dir=data/releases
current=$dir/catalog.json
next=$dir/catalog.json.next
previous=$dir/catalog.previous.json
if [ ! -s "$next" ]; then
    echo "缺少待安装文件 $next" >&2
    exit 1
fi
mkdir "$dir/.installing" || { echo '已有目录更新正在执行，请检查后再试。' >&2; exit 1; }
trap 'rmdir "$dir/.installing"' EXIT
trap 'exit 1' HUP INT TERM

# Test the import against a read-only copy of the installed catalog first.
verify() {
    file=$1
    shift
    docker compose exec -T app /app/ccf-server verify-catalog "/app/releases/$file" "$@"
}
digest=$(verify catalog.json.next --against-current) || {
    echo '数据包预检失败，未替换文件或重启应用。请检查上传内容、目录冲突和容器版本。' >&2
    exit 1
}

status() {
    docker compose exec -T app wget -qO - http://127.0.0.1:8080/api/catalog/status
}
# Preserve the last good backup if retrying after an interrupted upload.
live=$(status || true)
if [ -s "$current" ] && printf '%s' "$live" | grep -q '"state":"current"'; then
    old=$(verify catalog.json)
    if [ "$old" != "$digest" ] && printf '%s' "$live" | grep -Fq "\"sha256\":\"$old\""; then
        cp -p "$current" "$previous.tmp"
        mv -f "$previous.tmp" "$previous"
    fi
fi
mv -f "$next" "$current"
docker compose restart app
i=0
while [ "$i" -lt 30 ]; do
    if docker compose exec -T app wget -qO /dev/null http://127.0.0.1:8080/ready 2>/dev/null; then
        live=$(status || true)
        if printf '%s' "$live" | grep -q '"state":"current"' &&
            printf '%s' "$live" | grep -Fq "\"sha256\":\"$digest\""; then
            echo "$live"
            exit 0
        fi
        break
    fi
    i=$((i + 1))
    sleep 1
done
echo '未能确认新版本生效，请检查 docker compose logs --tail=50 app，按 README 重新上传或回退。' >&2
exit 1
