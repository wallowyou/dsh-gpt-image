/**
 * GPT Image generation through an OpenAI-compatible images endpoint.
 *
 * The deployment configures a base URL, a model id, a default size and a
 * credential reference; the browser settings page writes the SK through the
 * credentials service, so the secret never enters the profile patch. The tool
 * posts to `<baseUrl>/v1/images/generations`, stores every returned image as a
 * PNG and returns the absolute paths.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, isAbsolute, join, resolve } from 'node:path'
import z from '@deepseek-ai/schemastery'

export const name = 'gpt-image'
export const inject = ['tools']

/** Live deployment settings; every field is volatile so the settings page edits it in place. */
export const Config = z.object({
  baseUrl: z.string().default('https://api.openai.com').volatile()
    .description('Images API base URL, e.g. https://api.openai.com or a relay root.'),
  model: z.string().default('gpt-image-1').volatile()
    .description('Image model id sent to the endpoint.'),
  apiKeyEnv: z.string().role('credential-ref').default('GPT_IMAGE_API_KEY').volatile()
    .description('Credential reference holding the SK.'),
  size: z.string().default('1024x1024').volatile()
    .description('Default image size.'),
})

/** Strip trailing slashes and a trailing `/v1` so the request path is appended once. */
function normalizeBaseUrl(raw) {
  const trimmed = String(raw ?? '').trim().replace(/\/+$/, '')
  return trimmed.replace(/\/v1$/, '')
}

/** Directory images default into when the call names none. */
function defaultDirectory() {
  const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
  return join(home, 'generated-images')
}

/** Read one non-empty credential value from the credentials service, then the launch environment. */
async function resolveKey(ctx, ref) {
  const credentials = ctx.get('credentials')
  if (credentials !== undefined) {
    const hit = await credentials.resolve(ref)
    if (hit !== undefined && typeof hit.value === 'string' && hit.value.trim() !== '') return hit.value.trim()
  }
  const fromEnv = process.env[ref]
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim()
  throw new Error(`gpt-image: no API key for ${ref}. Open 设置 → GPT Image and save the SK, or export ${ref}.`)
}

/**
 * Strip secret-looking substrings from text an endpoint returned, so an error echo
 * cannot move the key into the transcript, a log, or a shared screenshot.
 * The exact key in hand is replaced first; the patterns then cover other credentials
 * the endpoint might quote (another key, a bearer token, a JSON `api_key` field).
 * @param {string} text - endpoint text about to be surfaced.
 * @param {string} [secret] - the credential this call used, when known.
 * @returns {string} the same text with credential values replaced by `***`.
 */
function redactSecrets(text, secret) {
  let safe = String(text)
  if (typeof secret === 'string' && secret.length >= 8) safe = safe.split(secret).join('***')
  return safe
    .replace(/sk-[A-Za-z0-9_-]{4,}/g, 'sk-***')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{6,}/gi, '$1***')
    .replace(/("?(?:api[_-]?key|authorization|access[_-]?token|x-api-key)"?\s*[:=]\s*"?)([^"\s,}]+)/gi, '$1***')
}

/**
 * One HTTP failure carrying the endpoint's own message, with credentials removed.
 * @param {Response} response - failed response.
 * @param {string} [secret] - credential used by the failed request.
 */
async function failure(response, secret) {
  let body = ''
  try {
    body = redactSecrets((await response.text()).slice(0, 2000), secret)
  } catch (_error) {
    body = ''
  }
  return new Error(`gpt-image: image request failed with HTTP ${String(response.status)}${body === '' ? '' : `: ${body}`}`)
}

/** Media type of one source image, from its extension. */
const IMAGE_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}

/** @param {string} file - source image path. */
function mimeOf(file) {
  return IMAGE_MIME[extname(file).toLowerCase()] ?? 'application/octet-stream'
}

/** Resolve where an image call writes, from its own `dir` argument or the harness home. */
function outputDirectory(requested) {
  if (typeof requested === 'string' && requested.trim() !== '') {
    return isAbsolute(requested) ? requested : resolve(process.cwd(), requested)
  }
  return defaultDirectory()
}

/**
 * Store every image entry the endpoint returned, decoding base64 or downloading its URL.
 * @param {Array<{ b64_json?: string, url?: string }>} entries - response `data` entries.
 * @param {string} directory - destination directory, created when missing.
 * @param {AbortSignal} [signal] - caller signal for the download requests.
 * @returns {Promise<string[]>} absolute paths in response order.
 */
async function saveEntries(entries, directory, signal) {
  await mkdir(directory, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const paths = []
  for (const [index, entry] of entries.entries()) {
    let bytes
    if (typeof entry?.b64_json === 'string' && entry.b64_json !== '') {
      bytes = Buffer.from(entry.b64_json, 'base64')
    } else if (typeof entry?.url === 'string' && entry.url !== '') {
      const download = await fetch(entry.url, { signal })
      if (!download.ok) throw await failure(download)
      bytes = Buffer.from(await download.arrayBuffer())
    } else {
      throw new Error('gpt-image: the endpoint returned an entry without b64_json or url')
    }
    const file = join(directory, `gpt-image-${stamp}-${String(index + 1)}.png`)
    await writeFile(file, bytes)
    paths.push(file)
  }
  return paths
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {import('@deepseek-ai/schemastery').default} config
 */
export function apply(ctx, config) {
  const settings = () => ({
    baseUrl: normalizeBaseUrl(config.baseUrl.get()),
    model: String(config.model.get() ?? '').trim() || 'gpt-image-1',
    ref: String(config.apiKeyEnv.get() ?? '').trim() || 'GPT_IMAGE_API_KEY',
    size: String(config.size.get() ?? '').trim() || '1024x1024',
  })

  ctx.tools.register({
    name: 'generate_image',
    description: 'Generate images from a text prompt with the configured GPT Image endpoint and save them as PNG files. Returns absolute paths the caller can read back.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'What the image should show. Be specific about subject, style, composition and any text in the image.' },
        model: { type: 'string', description: 'Optional model id overriding the configured one, e.g. gpt-image-2.6-sunburst for polished output.' },
        size: { type: 'string', description: 'Image size such as 1024x1024, 1536x1024 or 1024x1536. Defaults to the configured size.' },
        count: { type: 'number', description: 'Number of images, 1 to 4. Defaults to 1.' },
        quality: { type: 'string', description: 'Optional quality such as low, medium or high, passed through to the endpoint.' },
        dir: { type: 'string', description: 'Optional absolute directory for the PNG files. Defaults to <DSH_HOME>/generated-images.' },
      },
      required: ['prompt'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          model: { type: 'string' },
          size: { type: 'string' },
          paths: { type: 'array', items: { type: 'string' } },
        },
        required: ['model', 'size', 'paths'],
        additionalProperties: false,
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Generated ${String(value.paths.length)} image(s) with ${value.model} at ${value.size}:\n${value.paths.join('\n')}`,
      }],
    },
    async execute(args, exec) {
      const prompt = typeof args?.prompt === 'string' ? args.prompt.trim() : ''
      if (prompt === '') throw new Error('gpt-image: "prompt" must be a non-empty string')
      const live = settings()
      const key = await resolveKey(ctx, live.ref)
      const rawCount = typeof args.count === 'number' && Number.isFinite(args.count) ? args.count : 1
      const count = Math.min(4, Math.max(1, Math.round(rawCount)))
      const size = (typeof args.size === 'string' && args.size.trim() !== '' ? args.size.trim() : live.size)
      const quality = typeof args.quality === 'string' && args.quality.trim() !== '' ? args.quality.trim() : undefined
      const model = typeof args.model === 'string' && args.model.trim() !== '' ? args.model.trim() : live.model
      const body = { model, prompt, n: count, size }
      if (quality !== undefined) body.quality = quality
      const response = await fetch(`${live.baseUrl}/v1/images/generations`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: exec.signal,
      })
      if (!response.ok) throw await failure(response, key)
      const payload = await response.json()
      const entries = Array.isArray(payload?.data) ? payload.data : []
      if (entries.length === 0) throw new Error('gpt-image: the endpoint returned no image data')
      const paths = await saveEntries(entries, outputDirectory(args.dir), exec.signal)
      return { model, size, paths }
    },
  })

  ctx.tools.register({
    name: 'edit_image',
    description: 'Edit one or more existing images with a text instruction through the configured GPT Image endpoint (multipart POST /v1/images/edits) and save the results as PNG files. Use it for "change this", "add that", restyling or inpainting an image the user supplied.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'The change to apply, e.g. "make the scarf bright red and keep everything else identical".' },
        images: {
          type: 'array',
          items: { type: 'string' },
          description: 'Absolute paths of 1 to 4 source images (PNG, JPEG or WebP), in the order the prompt refers to them.',
        },
        mask: { type: 'string', description: 'Optional absolute path of a mask PNG whose transparent pixels mark the region to repaint.' },
        model: { type: 'string', description: 'Optional model id overriding the configured one, e.g. gpt-image-2.6-sunburst for polished edits.' },
        size: { type: 'string', description: 'Output size such as 1024x1024, 1536x1024 or 1024x1536. Defaults to the configured size.' },
        count: { type: 'number', description: 'Number of results, 1 to 4. Defaults to 1.' },
        quality: { type: 'string', description: 'Optional quality such as low, medium or high, passed through to the endpoint.' },
        dir: { type: 'string', description: 'Optional absolute directory for the PNG files. Defaults to <DSH_HOME>/generated-images.' },
      },
      required: ['prompt', 'images'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          model: { type: 'string' },
          size: { type: 'string' },
          paths: { type: 'array', items: { type: 'string' } },
        },
        required: ['model', 'size', 'paths'],
        additionalProperties: false,
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Edited into ${String(value.paths.length)} image(s) with ${value.model} at ${value.size}:\n${value.paths.join('\n')}`,
      }],
    },
    async execute(args, exec) {
      const prompt = typeof args?.prompt === 'string' ? args.prompt.trim() : ''
      if (prompt === '') throw new Error('gpt-image: "prompt" must be a non-empty string')
      const sources = Array.isArray(args.images)
        ? args.images.filter((entry) => typeof entry === 'string' && entry.trim() !== '')
        : []
      if (sources.length === 0) throw new Error('gpt-image: "images" needs at least one absolute file path')
      if (sources.length > 4) throw new Error('gpt-image: at most 4 source images per edit')
      const live = settings()
      const key = await resolveKey(ctx, live.ref)
      const rawCount = typeof args.count === 'number' && Number.isFinite(args.count) ? args.count : 1
      const count = Math.min(4, Math.max(1, Math.round(rawCount)))
      const size = (typeof args.size === 'string' && args.size.trim() !== '' ? args.size.trim() : live.size)
      const quality = typeof args.quality === 'string' && args.quality.trim() !== '' ? args.quality.trim() : undefined
      const model = typeof args.model === 'string' && args.model.trim() !== '' ? args.model.trim() : live.model
      const form = new FormData()
      for (const file of sources) {
        const bytes = await readFile(file, { signal: exec.signal })
        form.append('image', new Blob([bytes], { type: mimeOf(file) }), basename(file))
      }
      if (typeof args.mask === 'string' && args.mask.trim() !== '') {
        const maskBytes = await readFile(args.mask, { signal: exec.signal })
        form.append('mask', new Blob([maskBytes], { type: 'image/png' }), basename(args.mask))
      }
      form.append('prompt', prompt)
      form.append('model', model)
      form.append('n', String(count))
      form.append('size', size)
      if (quality !== undefined) form.append('quality', quality)
      const response = await fetch(`${live.baseUrl}/v1/images/edits`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}` },
        body: form,
        signal: exec.signal,
      })
      if (!response.ok) throw await failure(response, key)
      const payload = await response.json()
      const entries = Array.isArray(payload?.data) ? payload.data : []
      if (entries.length === 0) throw new Error('gpt-image: the endpoint returned no image data')
      const paths = await saveEntries(entries, outputDirectory(args.dir), exec.signal)
      return { model, size, paths }
    },
  })
}
