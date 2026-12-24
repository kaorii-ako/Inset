#!/usr/bin/env node
import { createServer } from 'node:http'

const port = Number(process.argv[process.argv.indexOf('--port') + 1])
const key = `Bearer ${process.env.LLAMA_API_KEY}`
createServer(async (request, response) => {
  if (request.url === '/health') return response.end('ok')
  if (request.headers.authorization !== key) return response.writeHead(401).end()
  let body = ''
  for await (const chunk of request) body += chunk
  try {
    const answer = await fetch(process.env.INSET_TEST_THINK, { method: 'POST', body })
    response.writeHead(answer.status).end(await answer.text())
  } catch {
    response.writeHead(500).end()
  }
}).listen(port, '127.0.0.1', () => console.log(`listening on http://localhost:${port}`))
