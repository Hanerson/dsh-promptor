# Promptor 安装指令

给 agent 执行的安装手册。用户说「参考 https://github.com/Hanerson/dsh-promptor/install-instruction.md 安装」时，从 §2 开始按顺序执行。

仓库：<https://github.com/Hanerson/dsh-promptor>
纯文本版：<https://raw.githubusercontent.com/Hanerson/dsh-promptor/main/install-instruction.md>

## 1. 事实

| 项 | 值 |
|---|---|
| 包名 | `@local/dsh-promptor` |
| 插件行 id | `promptor` |
| Host 半部 | `<DIR>/index.js`，依赖 `llm` 服务 |
| Client 半部 | `<DIR>/client.js`，无构建步骤 |
| bundle 补丁 | `<DIR>/cordis.patch.yml` |
| 运行期依赖 | `@deepseek-ai/schemastery@3.19.0` |
| 平台 | Web GUI |
| 安装方式 | 从源码目录安装，profile 依赖记为 `link:<DIR>` |
| 装好的状态 | `dsh.profile.bundles` 含 `@local/dsh-promptor`，`promptor` 行已加载，输入框工具栏最左侧出现 ✨ |

`<DIR>` 是源码目录的绝对路径，安装后必须长期保留。

## 2. 确认安装路径与目标 profile

开始前必须拿到 `<DIR>` 和目标 `<profile>`。

用户已给出这两项时直接使用，进入 §3。

缺任一项时先询问用户，同时给出以下选项供选择，等用户选定后再继续。

安装路径：

| 选项 | 路径 | 说明 |
|---|---|---|
| A | `<DSH_HOME>/plugins/dsh-promptor` | 独立目录，推荐 |
| B | `~/dsh-plugins/dsh-promptor` | 与 DSH 数据目录分开 |
| C | 用户指定的其他绝对路径 | |

目标 profile：

| 选项 | profile | 说明 |
|---|---|---|
| A | 当前会话所在 profile | 安装后本会话可用，推荐 |
| B | `<DSH_HOME>/profiles/` 下的其他 profile | 先列出目录名供用户选择 |

`<DSH_HOME>` 默认 `~/.dsh`，profile 目录为 `<DSH_HOME>/profiles/<profile>`。下文命令中的 `<DIR>` 需替换为实际绝对路径，`<profile>` 同理。

## 3. 环境检查

```sh
node -v; pnpm -v; git --version
echo "$DSH_HOME $DSH_PROFILE"
```

```powershell
node -v; pnpm -v; git --version
"$env:DSH_HOME $env:DSH_PROFILE"
```

要求 Node 20 以上、pnpm 可用。pnpm 缺失时装 `pnpm@11`，装完重跑本节。

确认用户使用的是 Web GUI。Desktop 不支持本插件，遇到时停止并告知用户。

## 4. 获取源码

`<DIR>` 已有可用检出时直接使用，判定条件是 `<DIR>/package.json` 的 `name` 为 `@local/dsh-promptor`。需要更新时执行 `git -C "<DIR>" pull --ff-only`。

否则克隆：

```sh
mkdir -p "$(dirname "<DIR>")"
git clone --depth 1 https://github.com/Hanerson/dsh-promptor.git "<DIR>"
```

```powershell
New-Item -ItemType Directory -Force (Split-Path "<DIR>") | Out-Null
git clone --depth 1 https://github.com/Hanerson/dsh-promptor.git "<DIR>"
```

判定：`<DIR>/package.json` 的 `name` 为 `@local/dsh-promptor`，且 `<DIR>/cordis.patch.yml` 存在。

## 5. 安装依赖

```sh
pnpm -C "<DIR>" install --frozen-lockfile
```

Host 半部加载时 import `@deepseek-ai/schemastery`，缺少该依赖会导致 `promptor` 行加载失败。

判定：`<DIR>/node_modules/@deepseek-ai/schemastery/package.json` 存在。

## 6. 安装到 profile

先读 `<profile 目录>/package.json`：

| 现状 | 动作 |
|---|---|
| 无 `@local/dsh-promptor` 依赖 | 执行下面的安装路线 |
| 依赖指向同一 `<DIR>` 且可解析 | 已安装，跳到 §7 |
| 依赖指向其他路径，或该路径不存在 | 先 `remove_bundle`，target 为 `@local/dsh-promptor`，再安装；卸载失败时直接安装 |

安装路线按 A、B、C 的顺序选择第一个可用的。

### 路线 A：plugin_manager

`action: install_bundle`，`target` 为 `<DIR>`。该调用会请求用户授权。

| 返回 | 下一步 |
|---|---|
| `application: applied` | §7 |
| `application: restart-required` | §7，重启交给用户 |
| `error.code: already-installed` | `remove_bundle` 后重试 |
| 其他 `failed` | 按 `error.code` 与 `error.diagnostic` 处理 |

结果中出现 `pendingBuilds` 时停止并报告用户。

### 路线 B：dsh 命令行

```sh
dsh plugin --profile "<profile>" add "<DIR>"
```

安装后需要用户重启 DSH 才生效。

### 路线 C：GUI

请用户打开 设置 → 插件 → 添加插件，填入 `<DIR>`，确认后刷新页面。

## 7. 加载

| 安装结果 | 动作 |
|---|---|
| `applied` | 请用户刷新页面，加载 `client.js` |
| `restart-required`、路线 B、路线 C | 请用户完全退出 DSH 后重新启动 |

## 8. 验证

### 文件层

读 `<profile 目录>/package.json`，确认 `dependencies["@local/dsh-promptor"]` 指向 `<DIR>`，且 `dsh.profile.bundles` 包含 `@local/dsh-promptor`。

确认 profile 的 `node_modules/@local/dsh-promptor` 指向 `<DIR>`：

```sh
readlink -f "$DSH_PROFILE_DIR/node_modules/@local/dsh-promptor"
```

```powershell
(Get-Item "$env:DSH_PROFILE_DIR\node_modules\@local\dsh-promptor").Target
```

### 加载层

按可用工具选择一条：

- `plugin_manager`：`list_plugins` 中出现行 id `promptor`
- `profile_status`：`configuredBundles` 中该条目没有 `error`
- `dsh`：`dsh --profile "<profile>" --dump-config` 输出中出现 `@local/dsh-promptor`

### 能力层

请用户确认三项：输入框工具栏最左侧出现 ✨ 按钮；设置中出现「提示词优化」页面；设置 → 插件 中该插件已启用。

验证结论只取自上述三层。

### 清单

- [ ] `<DIR>/package.json` 的 `name` 为 `@local/dsh-promptor`
- [ ] `<DIR>/node_modules/@deepseek-ai/schemastery` 存在
- [ ] profile 依赖为 `link:<DIR>`
- [ ] `dsh.profile.bundles` 含 `@local/dsh-promptor`
- [ ] `promptor` 行已加载
- [ ] 用户确认 ✨ 按钮出现

## 9. 汇报

```
Promptor 安装：成功 / 待用户确认 / 失败
- 源码目录：<DIR>，版本 x.y.z
- Profile：<profile>，<profile 目录>
- 安装方式：plugin_manager / dsh 命令行 / GUI
- 验证：文件层 通过 · 加载层 通过，方式 <...> · 按钮 待用户确认
- 需要用户：<剩余步骤，没有则写无>
- 备注：<已知限制>
```

## 10. 故障处理

| 现象 | 处理 |
|---|---|
| `cannot resolve profile bundle "@local/dsh-promptor"` | 按 §6 第三行处理，先确认 `<DIR>` 存在 |
| `ERR_MODULE_NOT_FOUND: @deepseek-ai/schemastery` | 重跑 §5，然后重启 DSH 或重载 `promptor` 行 |
| `already-installed` | `remove_bundle` 后重新安装 |
| `not-bundle` | `target` 改为仓库根目录 |
| registry 超时或 4xx | 加 `--registry=https://registry.npmmirror.com/` 重试一次 |
| 没有 ✨ 按钮 | 请用户硬刷新页面并确认加载层通过；仍未出现则取浏览器控制台报错 |
| 点击后提示没有模型 | 请用户在 设置 → 模型 选择默认模型；插件安装已完成 |

## 11. 卸载

`plugin_manager` 执行 `remove_bundle`，target 为 `@local/dsh-promptor`。命令行执行：

```sh
dsh plugin --profile "<profile>" remove @local/dsh-promptor
```

卸载完成后再删除 `<DIR>`。

## 12. 约束

- 不手写 profile 的 `package.json` 与 `cordis.patch.yml`
- 不在 profile 目录执行 pnpm
- 不把插件复制进 DSH 安装目录，不使用 `npm i -g`
- 不修改用户的其他 bundle、agent preset 与模型设置
- 不自行重启 DSH 进程
- 未经 §8 验证不报告安装成功
