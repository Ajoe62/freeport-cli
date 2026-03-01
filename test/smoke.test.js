'use strict';

const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');
const { killPort } = require('../lib/killer');
const pkg = require('../package.json');

const CLI_PATH = path.join(__dirname, '..', 'bin', 'cli.js');

function runCli(args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: 'utf8'
  });
}

function assertContains(output, expected, label) {
  assert(
    output.includes(expected),
    `${label} did not include expected text: "${expected}"\nActual output:\n${output}`
  );
}

async function main() {
  {
    const result = runCli(['--help']);
    assert.strictEqual(result.status, 0, '--help should exit with code 0');
    assertContains(result.stdout, 'Usage:', '--help stdout');
  }

  {
    const result = runCli(['--version']);
    assert.strictEqual(result.status, 0, '--version should exit with code 0');
    assert.strictEqual(result.stdout.trim(), pkg.version, '--version output should match package version');
  }

  {
    const result = runCli([]);
    assert.strictEqual(result.status, 1, 'missing port should exit with code 1');
    assertContains(result.stderr, 'No port provided', 'missing port stderr');
  }

  {
    const result = runCli(['abc']);
    assert.strictEqual(result.status, 1, 'invalid string port should exit with code 1');
    assertContains(result.stderr, 'Invalid port', 'invalid string stderr');
  }

  {
    const result = runCli(['0']);
    assert.strictEqual(result.status, 1, 'port 0 should exit with code 1');
    assertContains(result.stderr, 'Invalid port', 'port 0 stderr');
  }

  {
    const result = runCli(['65536']);
    assert.strictEqual(result.status, 1, 'port > 65535 should exit with code 1');
    assertContains(result.stderr, 'Invalid port', 'port 65536 stderr');
  }

  {
    const result = await killPort(-1);
    assert.strictEqual(typeof result, 'object', 'killPort should return an object');
    assert.strictEqual(result.killed, false, 'invalid port result should have killed=false');
    assert.strictEqual(result.pid, null, 'invalid port result should have pid=null');
    assert.strictEqual(result.port, -1, 'invalid port result should include the provided port');
    assert(Array.isArray(result.pids), 'result.pids should be an array');
    assert.strictEqual(typeof result.error, 'string', 'invalid port result should include an error string');
    assertContains(result.error, 'Invalid port', 'invalid port error');
  }

  {
    const port = 65099;
    const result = await killPort(port);
    assert.strictEqual(typeof result, 'object', 'killPort free-port result should be an object');
    assert.strictEqual(result.port, port, 'free-port result should include target port');
    assert.strictEqual(typeof result.killed, 'boolean', 'free-port result should include killed boolean');
    assert(Array.isArray(result.pids), 'free-port result should include pids array');

    if (!result.killed) {
      assert.strictEqual(result.pid, null, 'when not killed, pid should be null');
    }
  }

  console.log('Smoke tests passed.');
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});