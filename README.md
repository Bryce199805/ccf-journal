# CCF 推荐期刊会议目录

CCF 推荐学术会议和期刊的在线查询工具，支持中英双语切换（英文界面标题 `CCF Recommended List`）、分区查询、影响因子排序、收藏、自定义标签、备注以及跨设备同步等功能。

## 使用目录

- 页面支持中英双语（`ZH` / `EN`）：首次访问自动按浏览器语言选择，点击页头按钮切换后持久化到 `localStorage`（`ccf_lang`），也可通过 `?lang=zh` 或 `?lang=en` 指定语言。英文模式下，学科领域、收录索引、中科院大类/小类、出版商、审稿周期及 Excel 导出表头均同步本地化。
- 页头的「数据说明」列出当前期刊的指标覆盖数、采集日期范围、超过 90 天和缺少采集日期的数量。IF 发布版和中科院小类各自列出最近核对日期。统计排除历史条目，会议只计本地已收录的记录。
- 按 `/` 键可快速聚焦搜索框；桌面表格视图中点击 `IF`、`CS`、`H` 列头可直接切换指标排序。默认搜索优先显示简称、ISSN 和 eISSN 精确匹配的条目。支持 `IEEE T-RO`、`TRO`、`ＴＰＡＭＩ`、`T.P.A.M.I.` 和 CCF 标注的旧简称。常见引文写法如 `J. Mach. Learn. Res.`、`IEEE Trans Pattern Anal Mach Intell` 也可检索。出版商筛选兼容 IEEE、ACM 和对应的英文全称。手动选择指标排序后按所选指标排列。
- 刊号可以省略连字符，也可粘贴 `ISSN: 0162-8828 / eISSN: 1939-3539`。同时给出两个刊号时，两者须指向同一期刊。
- 输入关键词后，点「仅匹配简称」可限定为完整的展示简称、CCF 标注或检索别名。比如输入 `EC` 后启用该选项，只显示 `ECJ` 和 `ENTCOM`。卡片和表格标出命中的别名，详情列出全部保留写法。保存方案、分享筛选链接和导出结果都沿用该条件，清空搜索时自动关闭。
- 在对比窗口点「保存组合」，以后从「筛选方案与历史」打开。组合在当前浏览器按账号或访客设备隔离，只保存期刊引用、名称、顺序、所选学科和差异选项。重新打开时按最新目录取数，保留当前筛选与临时对比栏。清空搜索和浏览历史不会删除组合。
- 常用筛选支持目录、领域、CCF 等级、中科院大类、TOP 和 JCR 分区。展开「高级筛选」可进一步限定收录索引、开放获取方式、新锐大类、出版商、JIF 学科、影响因子、年发文量、自引率和审稿周期。
- 「影响因子核对状态」可选 IF 发布版已核对、发布版待核对或暂无 IF。前两项可叠加数值范围，零值也计入有数值的期刊。选择「暂无 IF」会停用 IF 上下限。筛选链接、保存方案和导出结果均沿用该条件。
- 「中科院小类」按各刊最新收录年份匹配。选定学科后可多选小类分区，不选区号时显示该学科所有已明确分区的期刊。小类与大类、JCR 条件可独立叠加。学科与区号须来自同一行，旧记录中多个学科共用一个区号的情况不参与小类筛选。卡片、表格、对比组合和导出结果均区分大类与所选小类。
- 在卡片或表格中点「对比」，跨页或跨搜索选择 2～4 本期刊，再点「开始对比」。同缩写期刊附有 ISSN。选择 JIF 学科后，对比表会分列学科分区与整体 JCR 分区，自动省略所有期刊都缺失的指标。勾选「只看差异」可以隐藏取值相同的行。对比选择按账号或访客设备保存在当前标签页，刷新后可继续，切换到会议时暂时隐藏。
- 点搜索框旁的历史图标，可保存当前已应用的筛选方案，从第一页恢复结果，或重新打开近期查看的期刊。方案与最近 10 条搜索、10 本期刊的浏览记录仅保存在当前浏览器，按账号或访客设备区分。可单独关闭记录或清空历史。
- 期刊详情支持复制分享链接。分享链接优先使用 ISSN 或电子 ISSN（例如 `?entry=issn-0734-2071`），可跨不同导入顺序的目录使用。旧数字链接仍按原库的条目编号打开。复制的链接不含筛选条件或个人信息，关闭详情可回到原筛选和页码。页面支持浅色、深色和跟随系统。

### 如何理解分区和投稿信息

收录索引综合期刊主索引和 JIF 学科行的收录信息，支持 SCIE、SSCI、AHCI 和 ESCI。同一本期刊可同时匹配多个索引，期刊详情的 JIF 学科行保留原始索引。

JCR 未指定学科时默认按各 JIF 学科中最高的有效分区筛选与展示（页面和导出列统一标为「JCR 分区」/ `JCR Quartile`）。指定学科后，只匹配该学科的分区，结果同时标出所选学科分区和整体 JCR 分区。中科院大类、TOP 和统计按每本期刊最新可用的中科院年份计算，详情保留已收录的历史年份；新锐分区单列。中科院小类按来源中的行逐项对应。旧快照若只保留多个小类和一个区号，无法确认的区号显示为「待核对」。

在「高级筛选」中可按简称来源筛选期刊，包括 CCF 目录、官方用法、社区惯用和实词首字母生成。前三类可在期刊详情中查看来源链接。若展示简称与 CCF 原标注不同，卡片、表格和详情会并列显示两者。对比表也会列出 CCF 原标注和简称来源。

期刊资料将投稿难度、经验录取率和带出版方来源的录取率分列。审稿周期筛选优先采用出版方提供的审稿时长，其次参考经验值。区间取上限，天数除以 7，月数乘以 52/12。仅有下限、首轮决定时间或无法换算的记录不参与周期上限筛选。各项数值范围均包含边界，缺失值不会按零处理。

卡片和表格里 IF 旁的年份指 JCR 发布版。详情列出核对来源和时间，若上一版数值也有独立证据，会同时显示上版 IF。未核实发布版的原值标为「待核对」，Excel 的「IF 发布版」列也沿用该标记，缺少 IF 的条目留空。指标采集、IF 核对和中科院小类核对日期分开显示，日期按北京时间换算。实时 IF 为采集时的快照。

来源明确标注未收录或暂无分区，并且没有有效 JIF 分区时，影响因子的 `0.000` 占位值按缺失处理。有分区依据的零值和其他指标的零值照常保留。

### 收藏与投稿

收藏期刊后可添加标签、设置投稿状态。取消收藏后仍能查看、修改或清空已有投稿状态。有标签时，先确认移除该条收藏的标签。

在「个人」一栏选择「有投稿记录」，或直接选择待投稿、已投稿、审稿中、返修、录用、拒稿。勾选「有备注」可查找已保存备注的期刊和会议。两项可组合筛选，手机上先展开「筛选条件」。关闭收藏筛选并选择「全部」目录后，也能找回已取消收藏或已退出目录的个人记录。

备注独立保存，未收藏的条目也可添加备注。未保存的草稿按账号或访客设备留在当前标签页，切换视图、翻页或刷新后可重新打开备注继续编辑。点「取消」放弃草稿，点「保存」才会同步。若其他设备已修改备注，可先查看新内容再决定采用哪一版。

访客收藏按设备保存。登录后可跨设备同步收藏、标签和备注。登录时合并同一期刊的标签。合并投稿状态时，优先保留账号已有状态，账号状态为空时采用访客状态。注册账号需使用 3～32 位字母、数字、下划线或连字符（`[A-Za-z0-9_-]`），密码长度为 8～64 位；退出登录时服务端会即时吊销当前 JWT 令牌。

### 导出

| 入口 | 文件与范围 | 投稿状态、标签和备注 |
| --- | --- | --- |
| 列表上方「导出结果 Excel」 | `ccf-results.xlsx`（英文界面为 `ccf-results-en.xlsx`）按当前筛选和排序导出所有页。所选中科院小类与对应区号、所选 JIF 学科与学科 JCR 分列展示，另列 JCR 分区。 | 不含，按收藏、投稿状态或备注筛选时也不含 |
| 期刊对比「导出对比 CSV」 | `ccf-comparison.csv` 在浏览器内生成，保留所选学科、列顺序和「只看差异」设置。 | 不含 |
| 收藏页「导出全部收藏 Excel」 | `ccf-favorites.xlsx`（英文界面为 `ccf-favorites-en.xlsx`）包含当前账号或访客的全部期刊和会议收藏，忽略当前分页和筛选。 | 包含，请谨慎分享 |

Excel 导出自动跟随当前界面语言（接口支持 `?lang=en`），工作表固定首行及前两列，包含中科院和新锐大类、小类分区及已有的年份信息。来源未逐一提供的小类区号标为「待核对」。
退出目录后仍有个人记录的期刊在 Excel 中标为「历史条目」。重新打开对比组合时，表头和导出的 CSV 也会保留这一提示。

表末另列「CCF 目录标注」「简称来源」「简称来源链接」。CCF 未标注简称时该栏留空。实词首字母生成的简称在 Excel 中不附链接。若生成时用到了已核实的主刊名，详情页单独标明「主刊名参考」。

## 技术栈

| 层 | 技术 |
|---|------|
| 前端 | React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + shadcn/ui |
| 后端 | Go 1.22 + Gin + SQLite (CGO) |
| 爬虫 | Node.js 20+（内置 HTTPS，无第三方运行时依赖） |
| 部署 | Docker (多阶段构建) + Nginx 反向代理 |

## 项目结构

```
├── scraper/          # LetPub 数据爬虫
│   ├── batch_scrape.js
│   ├── discover_non_ccf.js
│   ├── validate_data.js
│   ├── import_data.js    # 生成 server/db/import_data.json
│   └── lib/
├── server/           # Go 后端 API
│   ├── cmd/server/
│   ├── db/schema.sql
│   └── internal/
├── web/              # React 前端
│   ├── src/
│   ├── public/
│   └── tests/        # Playwright 端到端测试（含 i18n.cjs）
├── compose.yaml      # 默认 Docker Compose 部署入口
├── docker/
│   ├── Dockerfile    # 多阶段镜像构建（非 root 运行）
│   └── apply-catalog.sh
└── data/             # 目录与本地采集数据
    ├── all_journals_correct.json
    ├── ccf_catalog_meta.json
    ├── journal_identity_corrections.json
    ├── releases/
    │   └── catalog.json          # 单文件部署包（未纳入 Git / 构建上下文）
    ├── all_conferences_correct.json  # 本地会议源（打包输入）
    └── letpub_full.json              # 本地采集快照（打包输入）
```

## 本地开发

### 前置条件

- Node.js 20+
- Go 1.22+
- GCC 或 Clang（Go SQLite CGO 编译需要）

如使用容器部署，则只需安装 Docker 和 Docker Compose，无需在宿主机安装 Node.js、Go 或 C
编译器。

### 准备数据

```bash
# 将数据文件放入 data/ 目录（需自行准备）
# data/letpub_full.json - LetPub 爬取的期刊数据
# data/all_conferences_correct.json - CCF 会议列表
# data/all_journals_correct.json - CCF 期刊列表
# scraper/output/non_ccf_candidates.json - 发现脚本生成的 Non-CCF 候选

# 如需脱离 Docker 本地启动后端，生成 import_data.json
cd scraper && node import_data.js
```

### 启动后端

```bash
cd server
go run ./cmd/server
```

### 启动前端

```bash
cd web
npm install
npm run dev
```

前端开发服务器默认监听 `0.0.0.0:5173`，可通过 `http://本机局域网IP:5173` 访问，API 请求代理到 `http://localhost:8080`。

## Docker 部署

### 本地生成数据包

在有正式快照的本机仓库根目录执行以下命令。打包只读取本地文件，不会采集数据或修改正式快照。

```bash
# 可选。先预览与上次打包的差异，保留现有包和备份
npm --prefix scraper run bundle:data -- --preview

# 生成可上传的目录包
npm --prefix scraper run bundle:data
```

命令读取 `data/letpub_full.json`、与快照匹配的退出名单（若已发布）、官方期刊目录和现有会议目录，校验后原子生成 **`data/releases/catalog.json`**，并输出内容摘要和条目数。只需将此文件传到服务器仓库的 **`data/releases/`** 目录。该目录已从 Git 和镜像构建上下文中排除，上传时请保持文件字节不变。

预览结果保存在本机 `scraper/output/catalog-preview.json`。对照基准是本地已有的 `catalog.json`，首次打包时只统计覆盖情况。请特别查看 `removed` 中退出的期刊和 `changed` 中标有 `lost` 的期刊。即使总数相同，也会列出失去 IF 核对记录、小类区号、刊号或简称来源等信息的条目。`losses.casPairs` 按学科与区号的对应行数统计，其他覆盖项按期刊数统计。

预览报告中的 `review` 每次都会重新检查当前期刊，包括首次打包和内容未变时。查看 `review.issues` 可定位刊号重复、校验位不符、简称规则与刊名或 ID 不符、来源链接缺失或格式异常的条目。`review.generated` 列出用于生成简称的刊名，`review.shared` 按相同简称分组并附刊号。多刊共用简称不会被判为数据错误。链接检查在本地完成，网页内容仍需人工核对。

打包内容有变化时，差异写入 `scraper/output/catalog-changes.json`，通过格式、计数和摘要检查的旧包保存在 `scraper/output/catalog.previous.json`。内容相同会保留原包的生成时间和已有备份。上述文件仅供本地检查，服务器上的上一版由更新脚本单独保存。

### 首次部署或首次切换到单文件更新

服务器安装 Docker 和 Docker Compose，更新代码后在仓库根目录执行 `mkdir -p data/releases`，上传本地包为 `data/releases/catalog.json`，并确保非 root 容器用户 `ccf` 可读（若使用 `scp -p` / `rsync -a` 保留了本机 `0600` 权限，请先执行 `chmod 755 data/releases && chmod 644 data/releases/catalog.json`），然后执行以下命令。已有部署建议先备份用户数据库和密钥，首次启动会自动迁移投稿记录。

```bash
docker compose up -d --build
docker compose exec -T app wget -qO - http://127.0.0.1:8080/api/catalog/status
```

状态为 `current` 且 `active.sha256` 与本地打包输出一致时，说明新包已生效。首次启动会生成 JWT 密钥。SQLite 数据库和密钥均持久化在 `docker/data/`，更新目录时不要复制或替换该目录。
未切换过的旧部署可继续使用构建时提供的 `data/letpub_full.json` 和 `data/all_conferences_correct.json`，对应状态为 `legacy`。启用单文件包并确认状态为 `current` 后，旧服务器上此前手动放置、未被 Git 跟踪的旧散装文件（`data/letpub_full.json*`、`data/all_conferences_correct.json`、`data/all_letpub_data.json`）可安全清理，但切勿删除 `docker/data/`。启用单文件包后若挂载丢失，服务保留已导入版本。

安全起见，容器默认仅绑定本机回环地址 **`127.0.0.1:8080`**（不会直接暴露在公网网卡上），请按反代方式选择 `BIND_ADDRESS`：

- **宿主机直装 Nginx**：保持默认 `BIND_ADDRESS=127.0.0.1`，由 Nginx 反向代理 `http://127.0.0.1:8080`。
- **Docker 容器版 Nginx**（例如 `nginx-gateway` 经默认网桥代理 `http://host.docker.internal:8080` 或 `http://172.17.0.1:8080`）：在 `.env` 中设置 `BIND_ADDRESS=172.17.0.1`（或容器实际访问的宿主机网桥 IP），否则 Nginx 会因无法连通宿主机 `127.0.0.1` 返回 `502`。
- **受控内网直连 / 云安全组已拦截 8080 端口**：可设为 `BIND_ADDRESS=0.0.0.0`。

端口、监听地址、时区及安全选项均为可选配置（见 `.env.example`）；如需调整，复制 `.env.example` 为 `.env` 后重新启动即可：

```bash
cp .env.example .env
docker compose up -d --build
```

常用 `.env` 配置项与内置公网防护：

- `APP_PORT`（默认 `8080`）、`BIND_ADDRESS`（默认 `127.0.0.1`）、`TZ`（默认 `Asia/Shanghai`）。
- `TRUSTED_PROXIES`：受信任反代网段（逗号分隔 CIDR），默认仅信任回环与 RFC1918 内网段，防止公网客户端伪造 `X-Forwarded-For` 绕过限流；设为 `none` 可关闭反代 IP 解析。
- `CORS_ALLOWED_ORIGINS`：显式允许的跨域来源（逗号分隔），默认留空以关闭通配符跨域，适用于同源部署。
- 应用内置按 IP 分级限流（登录/注册、写入/导出与常规查询独立计数）、64 KiB JSON 请求体上限、严格 Content-Security-Policy 响应头以及非 root 容器运行（`ccf`）。

常用维护命令：

```bash
docker compose ps
docker compose logs -f --tail=100
docker compose restart
docker compose down
```

### 后续仅更新数据

在本地重新打包，将生成的单个文件**上传为**服务器仓库下的 `data/releases/catalog.json.next`。上传完成后在服务器仓库根目录运行以下命令。

```bash
sh docker/apply-catalog.sh
```

脚本先在内存中试导入，用只读方式读取当前目录及版本信息，不复制个人数据。若遇到同名刊身份冲突、退出名单不全或包损坏，脚本会在替换文件、备份和重启之前停止。通过后才保留上一份生效的包、原子替换文件、重启应用并核对实际版本。只更新数据无需重新构建镜像。程序升级仍运行 `docker compose up -d --build`。

重复上传相同内容时，脚本会核对服务状态和挂载文件。服务已正常使用该版本时会跳过重启，磁盘上的包缺失或损坏时会用上传文件修复。只有通过校验且与运行版本一致的原文件才会替换 `catalog.previous.json`。若预检期间又有上传，脚本会停止并保留新的 `.next` 文件，传输完成后重新执行即可。

如需单独检查，可运行 `docker compose exec -T app /app/ccf-server verify-catalog /app/releases/catalog.json.next --against-current`。旧版本的错误期刊身份与现有记录冲突时，回退同样会被阻止。请用已校正期刊身份的快照重新打包，保留当前数据库。

服务会核对数据包摘要、条目数、官方期刊关系和退出名单。校验失败时事务回滚，有旧目录的服务继续响应 `/ready`，页面提示更新失败，`/api/catalog/status` 返回 HTTP 503 和 `stale`。空库无法导入时启动失败。此时可重新上传正确包，或在有上一版本备份时执行以下命令。

```bash
cp -p data/releases/catalog.previous.json data/releases/catalog.json.next
sh docker/apply-catalog.sh
```

回退仅更新目录。已退出的期刊转为历史条目，已有收藏、标签、投稿状态和备注仍与原条目关联。摘要用于检查内容完整性，请通过可信渠道传输数据包。

若需要域名和 HTTPS，可让宿主机 Nginx 反向代理 `127.0.0.1:8080`；若 Nginx 运行在 Docker 容器中，请将 `proxy_pass` 指向 `http://host.docker.internal:8080`（或在 `.env` 中将 `BIND_ADDRESS` 设为 `172.17.0.1` 并代理 `http://172.17.0.1:8080`）。

### Nginx 反向代理配置示例

```nginx
server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate     /etc/nginx/ssl/your-domain.pem;
    ssl_certificate_key /etc/nginx/ssl/your-domain.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    location / {
        # 宿主机 Nginx 使用 127.0.0.1:8080；容器版 Nginx 配合 .env 中 BIND_ADDRESS=172.17.0.1 使用 host.docker.internal:8080
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 数据更新

CCF 期刊目录已扩展到全部十个领域，采用第七版正式目录（2026-03-31 发布，
2026-04-09 勘误）。会议目录仍单独维护，不随期刊目录更新。

期刊展示简称按出版方或学会明确使用的简称、CCF 现行简称、学术社区惯用简称的顺序选取。
缺少可靠简称时，取刊名各实词的首字母并转为大写，跳过冠词、介词、连词等虚词。
[期刊简称表](scraper/journal_abbr_overrides.json)记录刊名、来源与链接。
其中 `shortTitle` 只用于从已核实的主刊名生成首字母，不会修改完整刊名。
导入时重新计算 `journal_abbr`，保留原始 `ccf_abbr` 和多领域关系。
两种简称均可搜索，完整简称匹配时可省略空格、句点和连字符。
期刊改用有出处的简称后，可以把原先的生成写法放入同一规则的 `searchAliases`。这些写法在详情中单列为「检索别名」，只支持完整匹配，排在现行简称和 CCF 简称之后，不参与期刊身份匹配，也不作为简称来源。
更新简称表后，按上文的本地打包和发布步骤重新生成并应用 `data/releases/catalog.json`，无需重新抓取指标。

导入器将官方期刊目录与 LetPub 指标合并；没有 LetPub 详情的期刊也会入库并可检索、收藏。
多领域期刊保留各领域等级，领域与等级筛选要求同一条归属同时匹配。
更新数据库时保留条目 ID、用户收藏和笔记；从当前目录移除的旧期刊保留为历史条目，
不再进入常规目录列表，仍可通过原有收藏和详情链接访问。官方目录以外的已有 Non-CCF 期刊继续保留。

```bash
# 重建固定版本的期刊目录、来源元数据和差异报告
python3 scraper/collect_ccf_catalog.py
# 单独补全 CCF，复用进度并避免采集 Non-CCF 候选
cd scraper
CCF_ONLY=1 REFRESH_DAYS=90 npm run scrape
# 生成导入数据；Docker 构建也会自动执行
node import_data.js
```

差异报告在 `scraper/output/ccf_catalog_diff.json`；版本与来源在
`data/ccf_catalog_meta.json`。采集脚本采用固定提交的结构化转录，来源及正式 PDF
校验记录见 `docs/ccf-catalog-update.md`。再次运行目录重建时，差异基于当时的本地目录。
CCF_ONLY 报告只代表 CCF 详情补全，已有 Non-CCF 数据继续沿用；发布时仍需通过
完整数据校验，并保留成功的全量候选发现报告。

抓取流程固定使用 `data/all_journals_correct.json` 中的全部 CCF 期刊，并从 LetPub
“大类学科=计算机科学”搜索结果发现 Non-CCF 候选。Non-CCF 只有在详情页最新可用的
中科院分区满足“大类学科严格等于计算机科学，且大类分区为 1 区、2 区或 3 区”时才进入暂存数据。
新锐、JCR 和小类分区不参与准入。
策略版本升级后，会本地重评旧拒绝检查点：仍不符合的四区或非计算机大类无需重新联网；
此前仅因三区而被拒绝的候选会重新抓取详情并核验，不用删除历史进度。

只扩展 Non-CCF、不刷新已有 CCF 时可执行：

```bash
cd scraper
NON_CCF_ONLY=1 REFRESH_DAYS=365 npm run scrape
npm run validate:data
npm run publish:data
```

已有成功数据按刷新周期复用，新候选仍需通过详情身份与最新可用中科院大类分区校验。
`NON_CCF_ONLY` 与 `CCF_ONLY` 分别限定采集范围；发布前仍校验完整暂存数据。

所有命令从 `scraper/` 运行。自动测试只读取本地 fixture，不访问网络：

```bash
cd scraper
npm test
npm run validate:data -- --fixture
```

真实执行时先做 canary，再做全量。以下命令只生成 `scraper/output/` 下的候选、进度、
报告和 `letpub_full.staging.json`，不会直接覆盖正式文件：

```bash
cd scraper

# 候选发现 canary；通过后，不设置上限即可从页级进度继续全量发现
DISCOVERY_MAX_PAGES=2 npm run discover:non-ccf
npm run discover:non-ccf

# 详情 canary 会分层选择 CCF 与 Non-CCF，并要求实际出现接受和拒绝结果
MAX_JOURNALS=10 npm run scrape
npm run scrape

# 仅校验暂存数据，不发布
npm run validate:data

# 最终全量校验通过后，显式原子发布到 data/letpub_full.json
npm run publish:data
```

LetPub 的部分 WOS 数据仅在登录后可见。如需抓取这些字段，请从自己的 LetPub 登录会话中取得
Cookie，通过环境变量临时传入，并先运行鉴权 canary 验证其有效性（不要将 Cookie 写入仓库）：

```bash
export LETPUB_COOKIE='你的 LetPub Cookie'
npm run auth:canary
npm run scrape
```

`auth:canary` 默认检查期刊 `3567`，可用 `LETPUB_AUTH_CANARY_JOURNALID` 覆盖。未设置
`LETPUB_COOKIE` 时爬虫仍可匿名运行，但登录后才可见的 WOS 字段可能缺失；鉴权全量数据的
最终校验还会检查可信的 WOS 数据来源。

发现命令支持 `DISCOVERY_MAX_PAGES`、`DISCOVERY_DELAY_MS`（默认 12000）、
`DISCOVERY_JITTER_MS`（默认 1000）、`DISCOVERY_TIMEOUT_MS`（默认 20000）、
`DISCOVERY_RETRIES`（默认 3）和 `DISCOVERY_BACKOFF_MS`。详情命令支持
`MAX_JOURNALS`、`CANARY_CCF_JOURNALS`（默认 1）、`FORCE_REFRESH=1`、`REFRESH_DAYS`（默认 30）、
`SCRAPE_DELAY_MS`（联网执行不得低于 12000）、`SCRAPE_JITTER_MS`、
`SCRAPE_TIMEOUT_MS`、`SCRAPE_RETRIES` 和 `SCRAPE_BACKOFF_MS`。
`NON_CCF_FILE` 可覆盖候选输入路径；其余输入/输出路径也可使用脚本中同名的
`*_FILE` 环境变量覆盖，适合隔离 canary。

运行时文件及用途：

- `output/non_ccf_candidates.json`：成功完成本次请求页范围后生成的候选数组；每项含
  `journalid`、名称、简称、ISSN/EISSN、详情 URL 和来源页。
- `output/non_ccf_candidates.partial.json`：每页成功后保存的去重检查点；发现任务未完整
  成功时只更新此文件，不把正式候选标为成功。
- `output/discovery_progress.json` / `discovery_report.json`：每页状态、重试次数、失败类型、
  总页数、成功页/失败页和候选数。
- `output/letpub_full.staging.json`：基于现有正式数据构建的详情暂存结果；单本失败不会以空值
  覆盖旧数据。
- `output/scrape_progress.json` / `scrape_report.json`：每条任务的 `pending`、`success`、
  `rejected`、`not_found`、`parse_failed` 或 `rate_limited` 状态及闭合计数；拒绝项包含实际
  大类、分区和原因。有限 canary 报告使用 `mode=partial`，并以 `canaryCoverage` 明确记录
  本进度中已覆盖的 CCF、接受的 Non-CCF 和拒绝的 Non-CCF；任一类缺失时命令非零退出，
  再次运行相同 canary 命令会继续抽取未处理任务并累计覆盖。
- `output/identity_conflicts.json`：名称只能匹配或 journalid/ISSN/EISSN 冲突的机器可读报告。
- `output/validation_report.json`：结构、准入、CCF 关系、身份、计数和异常下降校验结果。

进程可用 `Ctrl-C` 安全中断。发现脚本按页、详情脚本按任务原子保存进度；使用相同命令重启
即可跳过仍在刷新周期内的 `success`/`rejected` 项并继续失败或待处理项。不要删除进度文件；
分区解析器升级后，旧版本产生的 `missing_cas_partition` 会自动重新处理一次，无需清理进度
或对全部任务执行强制刷新。
需要重新抓取所有任务时使用：

```bash
FORCE_REFRESH=1 npm run scrape
```

预期失败类型包括临时网络/HTTP 错误、LetPub 限流或验证码、搜索无结果、仅名称可匹配、
强身份冲突、详情结构异常和准入拒绝。限流任务会以非零退出状态提醒执行者；校验失败时
`npm run publish:data` 退出非零且正式文件保持不变。发布还要求发现报告为完整全量状态，
详情报告须为已完成的全量运行，并且内容摘要与待发布快照一致；canary 允许保留 `pending`，此时 `closed=false`，只能
校验、不能发布。旧 journalid/ISSN 仅作为查找提示，详情名称和 ISSN/EISSN 校验不一致时会
进入冲突报告。无法匹配 LetPub 的 CCF 仍以 CCF 全名保留，`journalid` 留空。

正式发布会同时生成 `data/letpub_full.json.retirements.json`。迁移原始快照时请同时复制此文件，以便旧库归档明确拒收的非 CCF 期刊。单文件部署的包已包含匹配的退出名单。

### 单独复核公开分区

普通详情页可核对小类分区，但可能缺失登录后可见的指标。下列命令只处理已有来源 ID 的期刊。默认命令只读本地证据，带 `--collect` 才会访问公开页，带 `--apply` 才写入补充文件。

```bash
npm --prefix scraper run audit:partitions -- --collect
npm --prefix scraper run audit:partitions
npm --prefix scraper run audit:partitions -- --apply
npm --prefix scraper run bundle:data
```

请求不发送登录凭据，间隔至少 30 秒。出现限流或访问限制时会停止，已获取的详情保存在 `scraper/output/public-partitions/`。先检查 `scraper/output/partition-audit.json` 的未匹配原因和各年份数量。只有来源 ID、刊名、串号、大类、TOP 标记和小类逐行匹配的分区才会采用，多个小类不得共享旧快照的单个区号。

本地补充文件 `data/letpub_full.json.partitions.json` 绑定正式快照摘要。导入和打包只合并与当前快照一致的补充信息，保留原始影响因子、JCR、采集日期及其他指标。正式快照更新后应重新核对。服务器仍然只需单文件包。

### 单独复核年度影响因子

`npm --prefix scraper run audit:metrics` 离线检查本地的 `data/letpub_full.json.metrics.json`。与分区补充文件一样，它仅适用于同一份原始快照。打包时会核对刊名、刊号、来源、时间和两个来源的数值。已有登录核对结果与公开页冲突时停止合并。只有本地原值与上版对照值一致时才展示上版 IF。补充 IF 不改变整条记录的采集日期。

新一轮核对时，在本地准备含 `snapshot` 和 `records` 的 JSON，字段示例见 [核对测试](scraper/lib/metric_evidence.test.js)。每项包括公开详情 `page`、另一来源的年度数据 `annual` 和核对时间 `checkedAt`。缺失的电子刊号需额外提供 OpenAlex 双刊号证据。仅在已纠正身份且没有旧指标时允许补入首次详情和两处来源一致的 JIF 排名。

```bash
npm --prefix scraper run audit:metrics -- --from=/path/to/review.json
npm --prefix scraper run audit:metrics -- --from=/path/to/review.json --apply
npm --prefix scraper run bundle:data
```

第一条只检查候选文件，第二条替换本地补充文件。快照、原始证据、差异报告和补充文件均留在本地。远端使用生成的 `data/releases/catalog.json`。

### 新增期刊数据校对

校对记录和已发布的补全见 [数据校对进度](docs/data-audit-progress.md)，逐字段来源保存在
`data/journal_identity_corrections.json`。更名续刊与同一串号下的缺失字段分别核对，不能直接
给现刊继承历史刊物的指标。

隔离审计入口需要 Node.js 和 Python 3（仅标准库），从仓库根目录运行：

```bash
node scraper/run_data_audit.js --auto --wait-for-cookie
```

先将自己的登录 Cookie 私密写入 `/tmp/ccf-letpub-audit-session.cookie`，权限设为 `0600`。
命令依次认证、试采与批量核对，结果及脱敏证据只写入 `scraper/output/` 的审计专用文件，
不直接发布指标。请求至少间隔 12 秒；认证请求的临时网络错误最多尝试三次。明确出现登录
门禁时保存断点并等待 Cookie 文件更新，再自动验证与续跑；未知页面或结构错误会停止，
不能据此断言 Cookie 失效。Cookie 不得写入仓库、报告或命令参数。
