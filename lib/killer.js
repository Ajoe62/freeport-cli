'use strict';

const { execSync } = require('child_process');

function parseWindowsPidsFromNetstat(output, targetPort) {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const pids = new Set();

  for (const line of lines) {
    if (!/^TCP\s+/i.test(line)) {
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length < 5) {
      continue;
    }

    const localAddress = parts[1];
    const pid = Number(parts[parts.length - 1]);

    const portMatch = localAddress.match(/:(\d+)$/);
    const localPort = portMatch ? Number(portMatch[1]) : NaN;

    if (Number.isInteger(pid) && pid > 0 && localPort === targetPort) {
      pids.add(pid);
    }
  }

  return Array.from(pids);
}

function parseUnixPids(output) {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const pids = new Set();

  for (const line of lines) {
    const maybePid = Number(line);
    if (Number.isInteger(maybePid) && maybePid > 0) {
      pids.add(maybePid);
    }
  }

  return Array.from(pids);
}

function isPermissionError(message) {
  return /denied|not permitted|access is denied|operation not permitted/i.test(message || '');
}

function killPidWindows(pid) {
  try {
    execSync(`taskkill /PID ${pid} /F`, { stdio: 'pipe' });
    return null;
  } catch (taskkillError) {
    const stderr = taskkillError && taskkillError.stderr ? String(taskkillError.stderr).trim() : '';
    const stdout = taskkillError && taskkillError.stdout ? String(taskkillError.stdout).trim() : '';
    const combined = [stderr, stdout].filter(Boolean).join(' ').trim();

    try {
      execSync(`powershell -NoProfile -Command "Stop-Process -Id ${pid} -Force"`, { stdio: 'pipe' });
      return null;
    } catch (psError) {
      const psStderr = psError && psError.stderr ? String(psError.stderr).trim() : '';
      const psStdout = psError && psError.stdout ? String(psError.stdout).trim() : '';
      const psMessage = [psStderr, psStdout].filter(Boolean).join(' ').trim();
      return psMessage || combined || (psError && psError.message ? psError.message : 'Unknown error');
    }
  }
}

async function killPort(port) {
  const baseResult = {
    killed: false,
    pid: null,
    port,
    pids: [],
    error: null
  };

  try {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return {
        ...baseResult,
        error: `Invalid port: ${port}. Please use a number from 1 to 65535.`
      };
    }

    const platform = process.platform;

    if (platform === 'win32') {
      let output = '';
      try {
        output = execSync('netstat -ano -p tcp', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (error) {
        const stderr = error && error.stderr ? String(error.stderr).trim() : '';
        const stdout = error && error.stdout ? String(error.stdout).trim() : '';
        const message = [stderr, stdout].filter(Boolean).join(' ').trim() || (error && error.message ? error.message : '');

        return {
          ...baseResult,
          error: isPermissionError(message)
            ? `Permission denied while checking port ${port}. Try running as Administrator.`
            : `Failed to inspect port ${port}: ${message}`
        };
      }

      const pids = parseWindowsPidsFromNetstat(output, port);
      if (pids.length === 0) {
        return baseResult;
      }

      for (const pid of pids) {
        const killError = killPidWindows(pid);
        if (killError) {
          return {
            ...baseResult,
            error: isPermissionError(killError)
              ? `Permission denied while killing PID ${pid} on port ${port}. Try running as Administrator.`
              : `Failed to kill PID ${pid} on port ${port}: ${killError}`
          };
        }
      }

      return {
        ...baseResult,
        killed: true,
        pid: pids[0],
        pids
      };
    }

    if (platform === 'darwin' || platform === 'linux') {
      let output = '';
      try {
        output = execSync(`lsof -ti tcp:${port}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (error) {
        const stderr = error && error.stderr ? String(error.stderr).trim() : '';
        const stdout = error && error.stdout ? String(error.stdout).trim() : '';
        const status = error && Number.isInteger(error.status) ? error.status : null;
        const message = stderr || (error && error.message ? error.message : '');

        if (status === 1 && !stdout && !stderr) {
          return baseResult;
        }

        if (/no such process|not found/i.test(message) || !message) {
          return baseResult;
        }

        return {
          ...baseResult,
          error: isPermissionError(message)
            ? `Permission denied while checking port ${port}. Try running with elevated privileges.`
            : `Failed to inspect port ${port}: ${message}`
        };
      }

      const pids = parseUnixPids(output);
      if (pids.length === 0) {
        return baseResult;
      }

      for (const pid of pids) {
        try {
          execSync(`kill -9 ${pid}`, { stdio: 'pipe' });
        } catch (error) {
          const stderr = error && error.stderr ? String(error.stderr).trim() : '';
          const message = stderr || (error && error.message ? error.message : 'Unknown error');
          return {
            ...baseResult,
            error: isPermissionError(message)
              ? `Permission denied while killing PID ${pid} on port ${port}. Try running with elevated privileges.`
              : `Failed to kill PID ${pid} on port ${port}: ${message}`
          };
        }
      }

      return {
        ...baseResult,
        killed: true,
        pid: pids[0],
        pids
      };
    }

    return {
      ...baseResult,
      error: `Unsupported platform: ${platform}`
    };
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    return {
      ...baseResult,
      error: `Unexpected failure while freeing port ${port}: ${message}`
    };
  }
}

module.exports = {
  killPort
};
