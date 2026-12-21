# ことば

24 篇初级日语语法笔记，按 N5、N4 分组。站点从 Markdown 构建首页、文章、搜索索引和本地字体。

## Cloudflare Pages

使用 GitHub 集成，生产分支为 `main`。构建目录为仓库根目录，构建命令为 `cd site && npm ci && npm run build`，静态输出目录为 `site/dist`。无需配置数据库或在仓库中保存访问令牌。

更新笔记后，将修改提交并推送到生产分支。连接 Cloudflare Pages 后，每次推送会触发重新构建和发布。

## 本地开发

在 `site` 目录运行 `npm ci`，然后运行 `npm run dev`。构建和测试方式见[站点说明](site/README.md)。
