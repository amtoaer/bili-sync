# Bili Sync Web

Solid 2 单页应用。使用 Bun 1.4（已验证 1.4.5），依赖锁定在 `bun.lock`。`bunfig.toml` 让 `bun run` 使用 Bun 运行前端工具，即使系统已安装 Node.js。从 `web/` 执行：

```sh
bun install --frozen-lockfile
bun run dev
```

开发服务器把 `/api` 和 `/api/ws` 代理到 `localhost:12345`。**开发模式会操作实际的后端**，不要在生产实例上试验清空、删除和全量更新。生产环境只需要 `bun run build` 生成的 `web/build/`，Rust 会嵌入静态文件，非资源路径回退到 `index.html`。不要改为哈希路由或依赖 Node 服务。

## 验证

```sh
bun run lint
bun run check
bun run test
bun run build
bun run playwright install chromium
bun run test:e2e
```

`test:e2e` 启动 `vite preview`，测试**上次 build** 的产物。可用 `CHROMIUM_PATH` 指向现有 Chromium。Playwright 用 `tests/e2e/mock.ts` 拦截 HTTP 和 WebSocket；新增测试请从这里导入 `test`，不要连真实服务。新增的接口响应应对照 Rust 的 `api/request.rs`、`api/response.rs` 和相应处理器更新。`bun run format` 使用 Oxfmt。

## 代码边界

- `src/main.tsx` 定义懒加载路由。`src/app` 管理外壳、主题和认证入口。`src/components/ui` 参考 Solid UI 的组合方式，基于 UI SDK 组件并使用原有 Slate 样式；保留其 MIT 许可。不要用上游生成器覆盖本地样式。图标使用 `@lucide/solid`，不是 Solid 1 的 `lucide-solid`。
- `src/api` 维护网络契约。HTTP 使用原始 Authorization，WebSocket 子协议是无填充的 Base64URL。`createRequest` 用于页面读取，切页或筛选变化时取消上次读取。写操作不自动重试。配置、凭证和表单草稿不能写入日志或浏览器持久化缓存。
- `src/features/videos/model.ts` 负责筛选和状态转换。批量操作只使用已加载的筛选快照，不含页码；不能把未知或损坏的筛选参数当作“全部”。重置结果只有改变的分 P，状态编辑结果则为全量。
- `src/features/settings` 使用 TanStack Form Core 而非 Solid 1 适配器。表单与标签页生命周期分离。Valibot 只校验，不拿解析后的子集覆盖完整配置。新增设置要同步维护字段路径、标签定位、校验和版本冲突策略。Cron、模板、正则和文件路径最终以服务端语义为准。
- `src/features/video-sources/rules.ts` 负责规则与编辑态互转。未编辑的原始条件须无损回传；组间为或、组内为且，空条件组会导致全部匹配。日期时间按服务器时区解释，不转换成浏览器 UTC 时间。
