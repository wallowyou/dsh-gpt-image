# GPT Image

在 OpenAI 兼容的生图端点上生成图片，并把结果保存成本机 PNG 文件。

## 配置

打开 **设置 → GPT Image**：

| 字段 | 说明 |
|---|---|
| API 地址 | 端点根地址，例如 `https://api.openai.com` 或中转站根地址。末尾多余的 `/v1` 会自动去掉。 |
| 模型 | 下拉可选 `gpt-image-2.6-flare`（快，适合草稿）与 `gpt-image-2.6-sunburst`（细节，适合成品）；选「自定义…」可手填任意模型 ID。 |
| 默认尺寸 | 未在调用中指定尺寸时使用，默认 `1024x1024`。 |
| API Key | 保存在本机凭据存储（`$DSH_HOME/.credentials.yaml`）中，不写入配置文件。 |

请求地址固定为 `<API 地址>/v1/images/generations`。

## 使用

让模型生成图片即可，例如「用 generate_image 画一只戴墨镜的猫」。工具参数：

- `prompt`（必填）：画面描述。
- `size`、`count`（1–4）、`quality`：按需覆盖默认值。
- `model`：按次切换模型，例如 `gpt-image-2.6-sunburst`。
- `dir`：保存目录；省略时保存到 `$DSH_HOME/generated-images`。

改图用另一个工具 `edit_image`：

- `prompt`（必填）：要做的修改，例如「把围巾改成亮红色，其余保持不变」。
- `images`（必填）：1–4 张源图的绝对路径（PNG / JPEG / WebP），顺序与提示词对应。
- `mask`：可选，遮罩 PNG；透明像素标记要重绘的区域，用于局部修改。
- 其余参数与 `generate_image` 相同。

返回值为绝对路径列表，模型可以继续读取这些文件。

## 限制

- 只实现了 OpenAI 兼容的 `/v1/images/generations` 与 `/v1/images/edits`，返回体支持 `b64_json` 或 `url` 两种形式。
- 不校验模型名与尺寸是否被端点支持，端点拒绝时原样返回其错误。
- 图片不会自动清理。
