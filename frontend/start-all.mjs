import { spawn } from 'node:child_process'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const pythonExe = path.join(rootDir, '.venv', 'Scripts', 'python.exe')
const isWin = process.platform === 'win32'

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    socket.setTimeout(500)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.connect(port, '127.0.0.1')
  })
}

const children = []

async function main() {
  const backendRunning = await isPortOpen(8000)
  if (backendRunning) {
    console.log('[BE] Backend already running on http://localhost:8000')
  } else {
    console.log('[BE] Starting FastAPI backend on http://localhost:8000 ...')
    const be = spawn(pythonExe, ['main.py'], {
      cwd: rootDir,
      stdio: 'inherit',
    })
    children.push(be)
  }

  console.log('[FE] Starting React frontend on http://localhost:3000 ...')
  const fe = spawn(isWin ? 'npx.cmd' : 'npx', ['react-scripts', 'start'], {
    cwd: __dirname,
    stdio: 'inherit',
    shell: isWin,
  })
  children.push(fe)

  const shutdown = () => {
    for (const child of children) {
      try {
        child.kill()
      } catch {
        // ignore
      }
    }
    process.exit(0)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  fe.on('exit', shutdown)
}

main()
