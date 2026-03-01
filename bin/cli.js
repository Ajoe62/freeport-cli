#!/usr/bin/env node

'use strict';

const chalk = require('chalk');
const { killPort } = require('../lib/killer');
const packageJson = require('../package.json');

function printHelp() {
  console.log('freeport-cli: Free up any port instantly.');
  console.log('');
  console.log('Usage:');
  console.log('  npx freeport-cli <port>');
  console.log('  npx freeport-cli --help');
  console.log('  npx freeport-cli --version');
}

function parsePort(value) {
  if (value === undefined) {
    return { ok: false, reason: 'missing' };
  }

  if (!/^\d+$/.test(value)) {
    return { ok: false, reason: 'invalid' };
  }

  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, reason: 'invalid' };
  }

  return { ok: true, port };
}

async function run() {
  const arg = process.argv[2];

  if (arg === '--help' || arg === '-h') {
    printHelp();
    process.exit(0);
  }

  if (arg === '--version' || arg === '-v') {
    console.log(packageJson.version);
    process.exit(0);
  }

  const parsed = parsePort(arg);
  if (!parsed.ok) {
    if (parsed.reason === 'missing') {
      console.error(chalk.red('Error: No port provided.'));
      printHelp();
    } else {
      console.error(chalk.red('Error: Invalid port. Please provide a number from 1 to 65535.'));
    }
    process.exit(1);
  }

  const result = await killPort(parsed.port);

  if (result.error) {
    console.error(chalk.red(result.error));
    process.exit(1);
  }

  if (result.killed) {
    if (result.pids && result.pids.length > 1) {
      console.log(chalk.green(`Killed ${result.pids.length} process(es) on port ${result.port}: ${result.pids.join(', ')}`));
    } else {
      console.log(chalk.green(`Killed process ${result.pid} on port ${result.port}.`));
    }
    process.exit(0);
  }

  console.log(chalk.yellow(`Nothing was running on port ${result.port}`));
  process.exit(0);
}

run().catch((error) => {
  const message = error && error.message ? error.message : String(error);
  console.error(chalk.red(`Unexpected error: ${message}`));
  process.exit(1);
});