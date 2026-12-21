# ことば

把同级目录 `初级日语语法复习笔记` 的第 01 至 24 篇 Markdown 编译为静态站点。每篇都有固定的 HTML 地址。站点没有账号、数据库、第三方统计或远程字体。

## 预览

双击 `dist/index.html` 即可阅读。建议在浏览器里使用同一个 HTTP 地址预览，以便各页面共用阅读设置和搜索历史。不同浏览器对本地文件的存储处理可能不同。

在 `site` 目录打开 PowerShell。构建需要 Node.js 20 或更高版本。新环境先安装锁定的依赖，已有 `node_modules` 时可跳过第一条命令。

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run preview
```

默认访问 [本机首页](http://127.0.0.1:4173/)。用 Ctrl+C 停止服务。`npm.cmd run dev` 会在保存笔记或 `src` 文件后重新构建，刷新页面即可查看。

如需在同一可信 Wi-Fi 下用手机预览，在另一个 PowerShell 窗口进入 `site`，将 `HOST` 设为电脑的局域网 IPv4 地址。下面的地址仅作示例，用 `ipconfig` 查看实际地址并替换。手机访问对应的 `http://192.168.1.20:4174/`。此时局域网内其他设备也可能访问这些公开页面，预览完关闭该窗口。

```powershell
$env:HOST = '192.168.1.20'
$env:PORT = '4174'
npm.cmd run preview
```

## 阅读

- 首页按 N5、N4 切换篇目。输入关键词或按 Ctrl+K / ⌘K 搜索。可按级别筛选，使用方向键和回车定位，Esc 收起结果。
- 电脑阅读页可以分别隐藏左右目录，或进入专心阅读模式。手机阅读页右下角提供本篇目录和阅读设置，点顶部「ことば」或使用系统返回键切换篇目。
- 主题、字号、字重、行距、边距、纸色、最近搜索和每篇阅读位置使用浏览器本地存储。不同浏览器和设备不自动同步。手动选择纸色后正文以该纸色为准，选「自動」恢复跟随站点主题。
- 表格优先自动换行。空间不足时，读音对照表按列对拆开，其他宽表分组并保留首列。

## 更新与发布

1. 编辑原笔记。文件名以 `01-` 至 `24-` 开头，保留 YAML 中的 `title`、`description`、`tags`、`seriesOrder`，并保持 `draft: false`。第一级标题从元数据生成，二至四级标题生成本篇目录。
2. 运行 `npm.cmd run build`。页面、`notes.js` 搜索索引和字体子集同步更新。构建不会修改原文，不会复制工作区中的 PDF、附录或其他笔记。
3. 如需检查，运行 `npm.cmd test`。需要本机 Chrome，也可以通过 `CHROME_PATH` 指向 Chromium 可执行文件。检查结果输出到终端，预览截图保存在 `test-output`。
4. 确定托管平台后，将 `dist` 中的文件整体发布到同一目录，首页为 `index.html`。链接均为相对路径，支持子目录。压缩包是构建时的快照，更新后可以重新打包。

```powershell
Compress-Archive -Path .\dist\* -DestinationPath .\kotoba-static.zip -Force
```

## 维护

- `src` 包含排版、标识、检索和阅读交互，`tools/build.mjs` 负责解析笔记和生成页面，`tools/fonts.mjs` 生成本地 WOFF2。
- 正文优先使用 [思源宋体日文版](https://github.com/adobe-fonts/source-han-serif)，再由简体中文版补足缺字。首页标语使用 [Yuji Boku](https://github.com/google/fonts/tree/main/ofl/yujiboku)。字体许可随站点保留在 `dist`。完整的构建用字库保存在 `fonts`。
- `.build-cache` 存放可重新生成的字体子集。不要直接修改 `dist` 里的生成文件，后续构建会覆盖它们。
