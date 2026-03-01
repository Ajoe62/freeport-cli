'use strict';

const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { killPort } = require('../lib/killer');
const pkg = require('../package.json');

const CLI_PATH = path.join(__dirname, '..', 'bin', 'cli.js');

function runCli(args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: 'utf8'
  });
}

function includes(text, expected) {
  return String(text || '').includes(expected);
}

function waitForReady(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for server readiness. stdout=${stdout} stderr=${stderr}`));
    }, timeoutMs);

    function cleanup() {
      clearTimeout(timeout);
      child.stdout.removeListener('data', onStdout);
      child.stderr.removeListener('data', onStderr);
      child.removeListener('exit', onExit);
    }

    function onStdout(data) {
      stdout += String(data);
      if (stdout.includes('SERVER_READY:')) {
        cleanup();
        resolve({ stdout, stderr });
      }
    }

    function onStderr(data) {
      stderr += String(data);
    }

    function onExit(code) {
      cleanup();
      reject(new Error(`Server exited early with code ${code}. stdout=${stdout} stderr=${stderr}`));
    }

    child.stdout.on('data', onStdout);
    child.stderr.on('data', onStderr);
    child.on('exit', onExit);
  });
}

function waitForExit(child, timeoutMs) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) {
      resolve(true);
      return;
    }

    const timeout = setTimeout(() => {
      child.removeListener('exit', onExit);
      resolve(false);
    }, timeoutMs);

    function onExit() {
      clearTimeout(timeout);
      resolve(true);
    }

    child.once('exit', onExit);
  });
}

async function startServer(basePort) {
  const serverScript = [
    "const http=require('http');",
    'const port=Number(process.argv[1]);',
    "const server=http.createServer((req,res)=>res.end('ok'));",
    "server.on('error',(err)=>{console.error('SERVER_ERR:'+err.code);process.exit(1);});",
    "server.listen(port,()=>console.log('SERVER_READY:'+port));",
    'setInterval(()=>{},1000);'
  ].join('');

  for (let i = 0; i < 30; i += 1) {
    const port = basePort + i;
    const child = spawn(process.execPath, ['-e', serverScript, String(port)], {
      stdio: ['ignore', 'pipe', 'pipe']
    });

    try {
      await waitForReady(child, 3000);
      return { child, port };
    } catch (error) {
      const message = error && error.message ? error.message : String(error);
      const inUse = /SERVER_ERR:EADDRINUSE/.test(message);
      if (inUse) {
        child.kill('SIGKILL');
        continue;
      }

      child.kill('SIGKILL');
      throw error;
    }
  }

  throw new Error('Could not start a test server on any candidate port.');
}

async function main() {
  const checks = [];

  function pass(id, label) {
    checks.push({ id, label, status: 'PASS' });
  }

  function fail(id, label, details) {
    checks.push({ id, label, status: 'FAIL', details });
  }

  function skip(id, label, details) {
    checks.push({ id, label, status: 'SKIP', details });
  }

  try {
    const help = runCli(['--help']);
    if (
      help.status === 0
      && includes(help.stdout, 'freeport-cli: Free up any port instantly.')
      && includes(help.stdout, 'Usage:')
    ) {
      pass('M01', 'Help message');
    } else {
      fail('M01', 'Help message', `status=${help.status} stdout=${help.stdout} stderr=${help.stderr}`);
    }

    const version = runCli(['--version']);
    if (version.status === 0 && version.stdout.trim() === pkg.version) {
      pass('M02', 'Version message');
    } else {
      fail('M02', 'Version message', `status=${version.status} stdout=${version.stdout} stderr=${version.stderr}`);
    }

    const missing = runCli([]);
    if (missing.status === 1 && includes(missing.stderr, 'No port provided')) {
      pass('M03', 'No port provided');
    } else {
      fail('M03', 'No port provided', `status=${missing.status} stdout=${missing.stdout} stderr=${missing.stderr}`);
    }

    const invalidText = runCli(['abc']);
    if (invalidText.status === 1 && includes(invalidText.stderr, 'Invalid port')) {
      pass('M04', 'Invalid string port');
    } else {
      fail('M04', 'Invalid string port', `status=${invalidText.status} stdout=${invalidText.stdout} stderr=${invalidText.stderr}`);
    }

    const invalidLow = runCli(['0']);
    if (invalidLow.status === 1 && includes(invalidLow.stderr, 'Invalid port')) {
      pass('M05', 'Invalid low range port');
    } else {
      fail('M05', 'Invalid low range port', `status=${invalidLow.status} stdout=${invalidLow.stdout} stderr=${invalidLow.stderr}`);
    }

    const invalidHigh = runCli(['65536']);
    if (invalidHigh.status === 1 && includes(invalidHigh.stderr, 'Invalid port')) {
      pass('M06', 'Invalid high range port');
    } else {
      fail('M06', 'Invalid high range port', `status=${invalidHigh.status} stdout=${invalidHigh.stdout} stderr=${invalidHigh.stderr}`);
    }

    const apiInvalid = await killPort(-1);
    if (
      apiInvalid
      && apiInvalid.killed === false
      && apiInvalid.pid === null
      && Array.isArray(apiInvalid.pids)
      && typeof apiInvalid.error === 'string'
      && includes(apiInvalid.error, 'Invalid port')
    ) {
      pass('M07', 'Programmatic invalid-port message');
    } else {
      fail('M07', 'Programmatic invalid-port message', JSON.stringify(apiInvalid));
    }

    const freePort = 65123;
    const nothing = runCli([String(freePort)]);
    if (nothing.status === 0 && includes(nothing.stdout, `Nothing was running on port ${freePort}`)) {
      pass('M08', 'Nothing running message');
    } else {
      fail('M08', 'Nothing running message', `status=${nothing.status} stdout=${nothing.stdout} stderr=${nothing.stderr}`);
    }

    try {
      const { child, port } = await startServer(46000);
      const killResult = runCli([String(port)]);
      const stopped = await waitForExit(child, 3000);

      if (
        killResult.status === 0
        && (includes(killResult.stdout, 'Killed process') || includes(killResult.stdout, 'Killed '))
        && stopped
      ) {
        pass('M09', 'Kill success message');
      } else {
        if (!stopped) {
          child.kill('SIGKILL');
        }
        fail('M09', 'Kill success message', `status=${killResult.status} stdout=${killResult.stdout} stderr=${killResult.stderr} stopped=${stopped}`);
      }

      const secondAttempt = runCli([String(port)]);
      if (secondAttempt.status === 0 && includes(secondAttempt.stdout, `Nothing was running on port ${port}`)) {
        pass('M10', 'Post-kill empty-port message');
      } else {
        fail('M10', 'Post-kill empty-port message', `status=${secondAttempt.status} stdout=${secondAttempt.stdout} stderr=${secondAttempt.stderr}`);
      }
    } catch (error) {
      fail('M09', 'Kill success message', error && error.message ? error.message : String(error));
      skip('M10', 'Post-kill empty-port message', 'Skipped because kill success scenario did not complete.');
    }

    skip('M11', 'Permission denied message', 'Environment-dependent: requires a protected process/port and limited privileges.');
    skip('M12', 'Multiple PID success message', 'Environment-dependent: requires multiple listeners bound to the same TCP port.');
    skip('M13', 'Unexpected error message', 'Environment-dependent: requires controlled command failure injection.');
  } catch (error) {
    fail('HARNESS', 'Test harness', error && error.stack ? error.stack : String(error));
  }

  let passCount = 0;
  let failCount = 0;
  let skipCount = 0;

  for (const check of checks) {
    if (check.status === 'PASS') {
      passCount += 1;
    }
    if (check.status === 'FAIL') {
      failCount += 1;
    }
    if (check.status === 'SKIP') {
      skipCount += 1;
    }

    const detail = check.details ? ` :: ${check.details}` : '';
    console.log(`[${check.status}] ${check.id} ${check.label}${detail}`);
  }

  console.log(`Summary: ${passCount} passed, ${failCount} failed, ${skipCount} skipped.`);

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});