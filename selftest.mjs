import http from 'node:http'
import { readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

process.env.GPT_IMAGE_API_KEY = 'sk-test'

// 1x1 transparent PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

let editBody = ''
let editType = ''
const server = http.createServer((req, res) => {
  const chunks = []
  req.on('data', (chunk) => { chunks.push(chunk) })
  req.on('end', () => {
    const body = Buffer.concat(chunks)
    if (req.headers.authorization !== 'Bearer sk-test') {
      res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'Incorrect API key provided: ' + String(req.headers.authorization) + ' - check your key.' } }))
      return
    }
    if (req.url === '/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ data: [{ id: 'gpt-image-2.6-flare' }, { id: 'gpt-image-2.6-sunburst' }] }))
      return
    }
    if (req.url === '/v1/images/generations') {
      const parsed = JSON.parse(body.toString('utf8'))
      if (parsed.prompt !== 'a cat') {
        res.writeHead(400).end('unexpected generation body')
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ data: [{ b64_json: PNG.toString('base64') }] }))
      return
    }
    if (req.url === '/v1/images/edits') {
      editBody = body.toString('latin1')
      editType = String(req.headers['content-type'] || '')
      res.writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ data: [{ b64_json: PNG.toString('base64') }] }))
      return
    }
    res.writeHead(404).end('not found')
  })
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port

const { apply } = await import('./index.js')

const values = {
  baseUrl: `http://127.0.0.1:${port}/v1/`,
  model: 'gpt-image-2.6-flare',
  apiKeyEnv: 'GPT_IMAGE_API_KEY',
  size: '1024x1024',
}
const config = Object.fromEntries(
  Object.entries(values).map(([key, value]) => [key, { get: () => value }]),
)

const tools = new Map()
const ctx = {
  tools: { register: (definition) => { tools.set(definition.name, definition) } },
  get: () => undefined,
  effect: () => () => {},
}
apply(ctx, config)

const out = join(process.cwd(), '.test-out')
await mkdir(out, { recursive: true })
const source = join(out, 'source.png')
await writeFile(source, PNG)

const generated = await tools.get('generate_image').execute(
  { prompt: 'a cat', dir: out }, { signal: AbortSignal.timeout(5000) },
)
const edited = await tools.get('edit_image').execute(
  { prompt: 'make it blue', images: [source], dir: out, count: 2 },
  { signal: AbortSignal.timeout(5000) },
)

const genBytes = await readFile(generated.paths[0])
const editBytes = await readFile(edited.paths[0])

const endpointCheck = await tools.get('check_endpoint').execute({}, { signal: AbortSignal.timeout(5000) })

// A rejected request must not echo the credential back into the error text.
const LEAKY_KEY = 'sk-live-abcdef123456789'
process.env.GPT_IMAGE_BAD_KEY = LEAKY_KEY
const badTools = new Map()
const badCtx = {
  tools: { register: (definition) => { badTools.set(definition.name, definition) } },
  get: () => undefined,
  effect: () => () => {},
}
apply(badCtx, Object.fromEntries(
  Object.entries({ ...values, apiKeyEnv: 'GPT_IMAGE_BAD_KEY' })
    .map(([key, value]) => [key, { get: () => value }]),
))
let rejection
try {
  await badTools.get('generate_image').execute({ prompt: 'x', dir: out }, { signal: AbortSignal.timeout(5000) })
} catch (error) {
  rejection = error
}

server.close()

const checks = {
  tools: [...tools.keys()],
  generate: {
    pathOk: existsSync(generated.paths[0]),
    pngMagic: genBytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
    model: generated.model,
    size: generated.size,
  },
  edit: {
    pathOk: existsSync(edited.paths[0]),
    pngMagic: editBytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
    count: edited.paths.length,
    multipart: editType.startsWith('multipart/form-data; boundary='),
    hasPromptField: editBody.includes('name="prompt"') && editBody.includes('make it blue'),
    hasImageField: editBody.includes('name="image"'),
    hasFilename: editBody.includes('filename="source.png"'),
    hasModel: editBody.includes('name="model"') && editBody.includes('gpt-image-2.6-flare'),
  },
  redaction: {
    threw: Boolean(rejection),
    leakedKey: rejection ? rejection.message.includes(LEAKY_KEY) : false,
    masked: rejection ? rejection.message.includes('***') : false,
    hasHint: rejection ? rejection.message.includes('Hint:') : false,
    message: rejection ? rejection.message.slice(0, 200) : '',
  },
  endpointCheck: {
    reachable: endpointCheck.reachable,
    authenticated: endpointCheck.authenticated,
    status: endpointCheck.status,
    modelListed: endpointCheck.modelListed,
    modelCount: endpointCheck.modelCount,
    message: endpointCheck.message,
  },
}

await rm(out, { recursive: true, force: true })
console.log(JSON.stringify(checks, null, 2))


