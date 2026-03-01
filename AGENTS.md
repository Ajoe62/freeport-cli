# AGENTS.md

## Project Overview

`freeport-cli` is a cross-platform Node.js CLI tool that frees a TCP port by terminating the process(es) currently bound to that port.

## Architecture

- `bin/cli.js`: CLI entrypoint. Parses args, validates port range, handles `--help` and `--version`, invokes core logic, and prints colorized output.
- `lib/killer.js`: Core cross-platform implementation for finding and killing PID(s) on a target port.
- `index.js`: Programmatic API export for `killPort`.
- `package.json`: Package metadata, executable mapping, dependencies, engine constraints.
- `.npmignore`: Excludes non-published files.
- `.gitignore`: Local VCS ignore rules.
- `README.md`: User-facing docs.
- `LICENSE`: MIT license text.

## Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Link package locally:
   ```bash
   npm link
   ```
3. Run CLI:
   ```bash
   freeport-cli 3000
   ```

## Manual Testing

1. Start a process on a known port (for example 3000):
   ```bash
   node -e "require('http').createServer(() => {}).listen(3000)"
   ```
2. In a new terminal, run:
   ```bash
   npx freeport-cli 3000
   ```
3. Verify process is terminated and port is freed.

## Edge Cases Handled

- No port argument provided.
- Port is zero, negative, above 65535, or non-numeric.
- Port already free (no matching process).
- Multiple PIDs using same port output from OS tooling.
- Permission denied during inspection or kill.
- Automatic platform branching for macOS/Linux/Windows.

## Publish to npm

1. Authenticate:
   ```bash
   npm login
   ```
2. Publish:
   ```bash
   npm publish
   ```

## Future Improvements

- Add automated integration tests with mocked process-table outputs.
- Add optional graceful shutdown mode before force-kill.
- Add JSON output flag for scripting/CI use.
- Add better handling for privileged/system-owned ports.