#!/bin/sh
# Run in the repository on the host. Keep staged files and backups on the
# same filesystem as the read-only directory mount so replacement is atomic.
set -eu
cd "$(dirname "$0")/.."
dir=data/releases
current=$dir/catalog.json
next=$dir/catalog.json.next
previous=$dir/catalog.previous.json
work=$dir/.installing
if [ ! -s "$next" ]; then
    echo "缺少待安装文件 $next" >&2
    exit 1
fi
mkdir "$work" || { echo '已有目录更新正在执行，请检查后再试。' >&2; exit 1; }
cleanup() {
    # Leave a rejected upload for inspection unless it has been superseded.
    if [ -f "$work/upload" ] && [ ! -e "$next" ]; then
        mv "$work/upload" "$next"
    fi
    rm -f "$work/upload" "$work/catalog.json" "$work/previous.json"
    rmdir "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

# Only install the exact bytes checked by the container, even if another
# upload starts while the preview is running.
mv "$next" "$work/upload"
cp -p "$work/upload" "$work/catalog.json"
verify() {
    file=$1
    shift
    docker compose exec -T app /app/ccf-server verify-catalog "/app/releases/$file" "$@"
}
digest=$(verify .installing/catalog.json --against-current) || {
    echo '数据包预检失败，未替换文件或重启应用。请检查上传内容、目录冲突和容器版本。' >&2
    exit 1
}

status() {
    docker compose exec -T app wget -qO - http://127.0.0.1:8080/api/catalog/status
}
is_active() {
    printf '%s' "$live" | grep -Fq '"state":"current"' &&
        printf '%s' "$live" | grep -Fq "\"sha256\":\"$1\""
}
# Preserve the last good backup if retrying after an interrupted upload.
live=$(status || true)
old=
if [ -s "$current" ] && printf '%s' "$live" | grep -q '"state":"current"'; then
    cp -p "$current" "$work/previous.json"
    if ! old=$(verify .installing/previous.json); then
        old=
        echo '原文件校验失败，保留已有备份。' >&2
    fi
fi
if [ -e "$next" ] || ! cmp -s "$work/upload" "$work/catalog.json"; then
    echo '预检期间上传文件发生变化，未安装。请在传输完成后重试。' >&2
    exit 1
fi
if [ -n "$old" ] && [ "$old" != "$digest" ] && is_active "$old"; then
    mv -f "$work/previous.json" "$previous"
fi
# Repacking identical data can change createdAt. Keep the original metadata
# if the mounted file is intact. A missing or damaged file still needs repair.
if [ "$old" != "$digest" ]; then
    mv -f "$work/catalog.json" "$current"
fi
rm -f "$work/upload"
if is_active "$digest"; then
    echo '相同版本已生效，无需重启。' >&2
    echo "$live"
    exit 0
fi
docker compose restart app
i=0
while [ "$i" -lt 30 ]; do
    if docker compose exec -T app wget -qO /dev/null http://127.0.0.1:8080/ready 2>/dev/null; then
        live=$(status || true)
        if is_active "$digest"; then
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
