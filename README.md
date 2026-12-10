# @wallowyou/dsh-gpt-image

English | [中文](README.zh.md)

A DeepSeek Harness bundle that adds **image generation** and **image editing** through any OpenAI-compatible GPT Image endpoint. The endpoint, model and API key are configured in **Settings → GPT Image**; the key lives in the harness credential store, never in configuration.

![Settings → GPT Image](docs/examples/settings.png)

## Install

```sh
dsh plugin add @wallowyou/dsh-gpt-image
```

Or, in the harness UI: **Plugins → Add plugin** and enter the package name.

Requires DSH `>=0.2.2-rc.5 <0.3.0`.

## Configure

Open **Settings → GPT Image**:

| Field | Meaning |
|---|---|
| API URL | Endpoint root, e.g. `https://api.openai.com` or a relay root. A trailing `/v1` is stripped. |
| Model | `gpt-image-2.6-flare` (fast drafts) or `gpt-image-2.6-sunburst` (detailed finals); choose **Custom…** to type any other model id. |
| Default size | Used when a call names no size. |
| API key | Stored in `$DSH_HOME/.credentials.yaml`; never written to the profile patch. |

Requests go to `<API URL>/v1/images/generations` and `<API URL>/v1/images/edits`.

## Tools

### `generate_image` — text to image

| Parameter | Notes |
|---|---|
| `prompt` | Required. |
| `model`, `size`, `count` (1–4), `quality` | Optional overrides. |
| `dir` | Output directory; defaults to `$DSH_HOME/generated-images`. |

### `edit_image` — edit existing images

Multipart `POST /v1/images/edits`.

| Parameter | Notes |
|---|---|
| `prompt` | Required; the change to apply. |
| `images` | Required; 1–4 absolute paths (PNG, JPEG, WebP). |
| `mask` | Optional PNG whose transparent pixels mark the region to repaint. |
| `model`, `size`, `count`, `quality`, `dir` | Same as above. |

Both tools return absolute paths to the saved PNG files.

### `check_endpoint` — diagnose without spending an image

Calls `GET <API URL>/v1/models` with the stored key and reports whether the URL is reachable, whether the key authenticates, and whether the configured model is offered. Nothing is generated, so it costs no image credits. Use it when a generation fails before blaming the prompt.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `401` / `403` | Key invalid, revoked, or not allowed for this model | Re-save the SK; check the key's permissions |
| `404` | API URL path wrong | Fill the root only — a trailing `/v1` is stripped, don't append `/images/generations` |
| `400` mentioning `model` | Model id not enabled for this key | Pick another model, or use **Custom…** with a valid id |
| `429` | Rate limited or out of quota | Wait, or check billing |
| Reachable but no model list | Relay without `/v1/models` | Generate one small image to confirm |

## Examples

Ask for an image in chat — the tool call and the saved file appear in the reply:

![Chat reply with the generated picture, its PNG path and the model that produced it](docs/examples/usage.jpg)

Then edit it — here the cat's coat was repainted and everything else kept:

![The same scene with the cat turned into an orange tabby](docs/examples/edit.jpg)

## Behaviour and limits

- Only the OpenAI-compatible `/v1/images/generations` and `/v1/images/edits` shapes are implemented. Responses may carry `b64_json` or `url`.
- Model ids and sizes are not validated locally; the endpoint's own error is returned.
- Error bodies are scrubbed of credential-looking text (`sk-…`, `Bearer …`, `api_key` / `authorization` values) before they are surfaced.
- Generated files are never deleted automatically.

## Development

From a checkout of the repository:

```sh
node selftest.mjs
```

The self test spins up a local mock endpoint and covers generation, multipart editing and credential redaction.

## License

MIT
