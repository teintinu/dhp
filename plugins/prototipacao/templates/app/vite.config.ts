import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import path from 'node:path'
import { parse } from 'yaml'

const root = __dirname
const configPath = path.join(root, 'prototyping.config.json')
const scenariosDir = path.join(root, 'src/data/scenarios')

function readConfig() {
  return JSON.parse(readFileSync(configPath, 'utf8'))
}

function scenarioIds() {
  if (!existsSync(scenariosDir)) return []
  return readdirSync(scenariosDir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml')).map(f => f.replace(/\.ya?ml$/, ''))
}

function fakeApi(): Plugin {
  return {
    name: 'pequab-fake-api',
    configureServer(server) {
      server.middlewares.use('/api', (req, res) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const send = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(body))
        }
        if (url.pathname === '/config') return send(200, readConfig())
        if (url.pathname === '/scenarios') return send(200, scenarioIds())
        if (url.pathname === '/roles') {
          const dir = path.join(root, 'src/data/roles')
          return send(200, existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.yml')).map(f => f.replace(/\.yml$/, '')) : [])
        }
        if (url.pathname.startsWith('/roles/')) {
          const id = decodeURIComponent(url.pathname.slice('/roles/'.length))
          const file = path.join(root, 'src/data/roles', `${id}.yml`)
          if (!existsSync(file)) return send(404, { erro: 'role não encontrado' })
          return send(200, parse(readFileSync(file, 'utf8')))
        }
        if (url.pathname.startsWith('/scenarios/')) {
          const id = decodeURIComponent(url.pathname.slice('/scenarios/'.length))
          const file = path.join(scenariosDir, `${id}.yml`)
          if (!existsSync(file)) return send(404, { erro: 'cenário não encontrado' })
          return send(200, { id, ...parse(readFileSync(file, 'utf8')) })
        }
        if (url.pathname === '/config' && req.method === 'POST') {
          let raw = ''
          req.on('data', chunk => { raw += chunk })
          req.on('end', () => {
            try {
              const patch = JSON.parse(raw || '{}')
              const config = readConfig()
              for (const key of ['size', 'scenario', 'testCase']) {
                if (key in patch) config[key] = patch[key]
              }
              writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n')
              send(200, { ok: true })
            } catch (error) {
              send(400, { erro: String(error) })
            }
          })
          return
        }
        if (url.pathname === '/approve' && req.method === 'POST') {
          let raw = ''
          req.on('data', chunk => { raw += chunk })
          req.on('end', () => {
            try {
              const body = JSON.parse(raw || '{}')
              const config = readConfig()
              config.approved = config.approved ?? {}
              if (body.approved === false) delete config.approved[body.id]
              else config.approved[body.id] = true
              writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n')
              send(200, { ok: true, id: body.id, approved: body.approved !== false })
            } catch (error) {
              send(400, { erro: String(error) })
            }
          })
          return
        }
        return send(404, { erro: 'rota fake inexistente' })
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), fakeApi()],
  server: { port: 5178 },
})
