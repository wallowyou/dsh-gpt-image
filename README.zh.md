# @wallowyou/dsh-gpt-image

[English](README.md) | 中文

一个 DeepSeek Harness 组合包：通过任意 OpenAI 兼容的 GPT Image 端点，提供**图片生成**与**图片编辑**。地址、模型和 API Key 在 **设置 → GPT Image** 里配置；Key 存放在 DSH 的凭据存储中，不会写入配置文件。

![设置 → GPT Image](docs/examples/settings.png)

## 安装

```sh
dsh plugin add @wallowyou/dsh-gpt-image
```

也可以在界面里：**插件 → 添加插件**，填入包名。

要求 DSH `>=0.2.2-rc.5 <0.3.0`。

## 配置

打开 **设置 → GPT Image**：

| 字段 | 含义 |
|---|---|
| API 地址 | 端点根地址，例如 `https://api.openai.com` 或中转站根地址；末尾的 `/v1` 会自动去掉。 |
| 模型 | `gpt-image-2.6-flare`（快，适合草稿）或 `gpt-image-2.6-sunburst`（细节，适合成品）；选「自定义…」可手填任意模型 ID。 |
| 默认尺寸 | 调用未指定尺寸时使用。 |
| API Key | 保存在 `$DSH_HOME/.credentials.yaml`；不会写进 profile 补丁。 |

请求地址固定为 `<API 地址>/v1/images/generations` 与 `<API 地址>/v1/images/edits`。

## 工具

### `generate_image` — 文生图

| 参数 | 说明 |
|---|---|
| `prompt` | 必填。 |
| `model`、`size`、`count`（1–4）、`quality` | 可选覆盖。 |
| `dir` | 输出目录；默认 `$DSH_HOME/generated-images`。 |

### `edit_image` — 改图

以 multipart 提交 `POST /v1/images/edits`。

| 参数 | 说明 |
|---|---|
| `prompt` | 必填；要做的修改。 |
| `images` | 必填；1–4 张绝对路径（PNG、JPEG、WebP）。 |
| `mask` | 可选，遮罩 PNG，透明像素标记要重绘的区域。 |
| `model`、`size`、`count`、`quality`、`dir` | 同上。 |

两个工具都返回保存好的 PNG 绝对路径。

### `check_endpoint` — 不花钱诊断配置

用已存的 SK 请求 `GET <API 地址>/v1/models`，报告：地址是否可达、key 是否通过鉴权、你配置的模型是否在列表里。不生成任何图片，所以不产生费用。出图失败时先跑它，再怀疑提示词。

## 排错

| 现象 | 可能原因 | 处理 |
|---|---|---|
| `401` / `403` | key 无效、被撤销，或没有该模型权限 | 重新保存 SK，检查 key 的权限 |
| `404` | API 地址路径不对 | 只填根地址：末尾的 `/v1` 会自动去掉，不要自己拼 `/images/generations` |
| `400` 且提到 `model` | 模型 ID 对这个 key 不可用 | 换一个模型，或用「自定义…」填有效 ID |
| `429` | 限流或额度用尽 | 稍后重试，或检查计费 |
| 可访问但拿不到模型列表 | 中转站没实现 `/v1/models` | 直接生成一张小图确认 |

## 示例

在对话里说一句需求，回复里直接出现图片、PNG 路径和使用的模型：

![对话回复里直接展示生成结果、文件路径与模型信息](docs/examples/usage.jpg)

再对它做编辑——只改猫的毛色，其余保持不变：

![同一场景，猫变成橘色虎斑](docs/examples/edit.jpg)

## 行为与限制

- 只实现 OpenAI 兼容的 `/v1/images/generations` 与 `/v1/images/edits` 两种请求形状；响应支持 `b64_json` 或 `url`。
- 不在本地校验模型 ID 与尺寸，端点拒绝时原样返回其错误。
- 错误响应体会先脱敏再展示（`sk-…`、`Bearer …`、`api_key` / `authorization` 的值），避免把密钥带进对话或日志。
- 生成的文件不会自动清理。

## 开发

```sh
node selftest.mjs
```

自检会起一个本地模拟端点，覆盖生成、multipart 编辑与密钥脱敏三条路径。

## 许可证

MIT
