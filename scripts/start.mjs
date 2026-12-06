import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DRIVER_DIR = path.join(ROOT_DIR, 'frontend', 'driver');
const GOV_DIR = path.join(ROOT_DIR, 'frontend', 'government');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend', 'ai-engine');

const args = new Set(process.argv.slice(2));
const INSTALL_ONLY = args.has('--install-only');
const BUILD_ONLY = args.has('--build-only');
const FORCE_BUILD = args.has('--force-build') || BUILD_ONLY;
const TEST_BACKEND = args.has('--test-backend');
const NO_OPEN = args.has('--no-open') || process.env.EV_NO_OPEN === '1';

const IS_WIN = process.platform === 'win32';
const NPM_BIN = IS_WIN ? 'npm.cmd' : 'npm';
const PORT = Number(process.env.PORT || 8000);

function log(msg) {
  console.log(`[EV SmartNav] ${msg}`);
}

function logError(msg) {
  console.error(`[EV SmartNav ERROR] ${msg}`);
}

function runSyncOrExit(cmd, cmdArgs, cwd, label) {
  log(label);
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    stdio: 'inherit',
    shell: IS_WIN,
  });
  if (res.error) {
    logError(`${label} failed: ${res.error.message}`);
    process.exit(1);
  }
  if (typeof res.status === 'number' && res.status !== 0) {
    logError(`${label} exited with code ${res.status}`);
    process.exit(res.status);
  }
}

function getLatestMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) return stat.mtimeMs;

  let maxMtime = stat.mtimeMs;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') {
      continue;
    }
    const childMtime = getLatestMtimeMs(path.join(targetPath, entry.name));
    if (childMtime > maxMtime) maxMtime = childMtime;
  }
  return maxMtime;
}

function needsFrontendBuild(frontendDir) {
  if (FORCE_BUILD) return true;
  const distIndex = path.join(frontendDir, 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) return true;

  const distMtime = fs.statSync(distIndex).mtimeMs;
  const watchTargets = [
    path.join(frontendDir, 'src'),
    path.join(frontendDir, 'public'),
    path.join(frontendDir, 'index.html'),
    path.join(frontendDir, 'package.json'),
    path.join(frontendDir, 'vite.config.ts'),
    path.join(frontendDir, 'tsconfig.app.json'),
    path.join(frontendDir, '.env'),
    path.join(ROOT_DIR, '.env'),
  ];

  return watchTargets.some((target) => getLatestMtimeMs(target) > distMtime);
}

function resolvePythonExecutable() {
  const candidates = IS_WIN
    ? [
        path.join(BACKEND_DIR, '.venv', 'Scripts', 'python.exe'),
        path.join(ROOT_DIR, '.venv', 'Scripts', 'python.exe'),
        'python',
      ]
    : [
        path.join(BACKEND_DIR, '.venv', 'bin', 'python'),
        path.join(ROOT_DIR, '.venv', 'bin', 'python'),
        'python3',
        'python',
      ];

  for (const candidate of candidates) {
    if (candidate.includes(path.sep)) {
      if (fs.existsSync(candidate)) return candidate;
      continue;
    }
    const check = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    if (check.status === 0) return candidate;
  }
  return null;
}

function ensurePythonReady(pythonExe) {
  const check = spawnSync(
    pythonExe,
    ['-B', '-c', 'import fastapi, uvicorn'],
    { cwd: BACKEND_DIR, stdio: 'pipe', encoding: 'utf-8' }
  );
  if (check.status !== 0) {
    logError(
      'Missing required Python dependencies (fastapi / uvicorn). ' +
        'Run: pip install -r backend/ai-engine/requirements.txt'
    );
    if (check.stderr) console.error(check.stderr.trim());
    process.exit(1);
  }
}

function checkHealthOnce() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${PORT}/api/health`, { timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

function openBrowser(url) {
  try {
    if (IS_WIN) {
      const opener = spawn('cmd', ['/c', 'start', '', url], {
        detached: true,
        stdio: 'ignore',
      });
      opener.unref();
    } else if (process.platform === 'darwin') {
      const opener = spawn('open', [url], { detached: true, stdio: 'ignore' });
      opener.unref();
    } else {
      const opener = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
      opener.unref();
    }
  } catch {
    // Non-fatal if running in a headless terminal
  }
}

async function ensureFrontendDepsAndBuilds() {
  const apps = [
    { name: 'Driver Portal (frontend/driver)', dir: DRIVER_DIR },
    { name: 'Government Portal (frontend/government)', dir: GOV_DIR },
  ];

  for (const app of apps) {
    const nodeModules = path.join(app.dir, 'node_modules');
    if (!fs.existsSync(nodeModules)) {
      runSyncOrExit(
        NPM_BIN,
        ['install', '--no-audit', '--no-fund'],
        app.dir,
        `Installing npm dependencies for ${app.name}...`
      );
    }
    if (!INSTALL_ONLY && needsFrontendBuild(app.dir)) {
      runSyncOrExit(NPM_BIN, ['run', 'build'], app.dir, `Building ${app.name}...`);
    }
  }
}

async function main() {
  if (TEST_BACKEND) {
    const pythonExe = resolvePythonExecutable();
    if (!pythonExe) {
      logError('Python 3 executable not found in PATH or .venv.');
      process.exit(1);
    }
    ensurePythonReady(pythonExe);
    runSyncOrExit(
      pythonExe,
      ['-B', '-m', 'unittest', 'test_bookings.py', 'test_phase_ab.py', '-v'],
      BACKEND_DIR,
      'Running backend booking and Phase A/B unit tests...'
    );
    return;
  }

  await ensureFrontendDepsAndBuilds();
  if (INSTALL_ONLY || BUILD_ONLY) {
    log(INSTALL_ONLY ? 'All frontend dependencies installed.' : 'Both frontend builds completed.');
    return;
  }

  const pythonExe = resolvePythonExecutable();
  if (!pythonExe) {
    logError('Python 3 executable not found in PATH or .venv.');
    process.exit(1);
  }
  ensurePythonReady(pythonExe);

  const portBusy = await checkHealthOnce();
  if (portBusy) {
    logError(`Port ${PORT} is already in use. Stop the existing server before running npm run dev.`);
    process.exit(1);
  }

  log(`Starting unified FastAPI + React server on http://localhost:${PORT} ...`);
  log(`  • Driver Portal (Auth & Dashboard) : http://localhost:${PORT}/`);
  log(`  • Government / Operator Portal     : http://localhost:${PORT}/admin`);
  log(`  • Backend APIs & Swagger Docs      : http://localhost:${PORT}/docs`);

  const serverProc = spawn(
    pythonExe,
    ['-B', '-m', 'uvicorn', 'main:app', '--host', '0.0.0.0', '--port', String(PORT)],
    {
      cwd: BACKEND_DIR,
      stdio: 'inherit',
    }
  );

  let shuttingDown = false;
  let browserOpened = false;
  let pollTimer = null;

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  pollTimer = setInterval(async () => {
    if (shuttingDown || browserOpened) return;
    const healthy = await checkHealthOnce();
    if (healthy) {
      browserOpened = true;
      stopPolling();
      log(`Server is ready at http://localhost:${PORT}`);
      if (!NO_OPEN) {
        openBrowser(`http://localhost:${PORT}`);
      }
    }
  }, 1000);

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    stopPolling();
    log(`Received ${signal}. Shutting down FastAPI server gracefully...`);

    if (!serverProc.pid || serverProc.killed) {
      process.exit(0);
      return;
    }

    try {
      serverProc.kill('SIGTERM');
    } catch {
      // Ignore if already exited
    }

    const forceTimer = setTimeout(() => {
      if (IS_WIN && serverProc.pid) {
        spawnSync('taskkill', ['/PID', String(serverProc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        try {
          serverProc.kill('SIGKILL');
        } catch {
          // Ignore
        }
      }
      process.exit(0);
    }, 4000);
    forceTimer.unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGBREAK', () => shutdown('SIGBREAK'));

  serverProc.on('error', (err) => {
    stopPolling();
    logError(`Failed to start FastAPI process: ${err.message}`);
    process.exit(1);
  });

  serverProc.on('exit', (code, signal) => {
    stopPolling();
    if (shuttingDown) {
      log('Shutdown complete.');
      process.exit(0);
    }
    if (signal) {
      log(`Backend stopped by signal ${signal}.`);
      process.exit(0);
    }
    if (code !== 0) {
      logError(`Backend exited unexpectedly with code ${code}.`);
    }
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  logError(err?.message || String(err));
  process.exit(1);
});

