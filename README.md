# freeport-cli

![npm version](https://img.shields.io/npm/v/freeport-cli)
![license](https://img.shields.io/npm/l/freeport-cli)
![platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue)

Free up any port instantly by killing the process bound to it.

## Installation

Run directly with `npx`:

```bash
npx freeport-cli 3000
```

Or install globally:

```bash
npm install -g freeport-cli
freeport-cli 3000
```

## Usage

```bash
npx freeport-cli 3000
npx freeport-cli --help
npx freeport-cli --version
```

## Programmatic Usage

```js
const { killPort } = require('freeport-cli');

async function run() {
  const result = await killPort(3000);
  console.log(result);
}

run();
```

## How It Works

- On macOS/Linux, it runs `lsof -ti tcp:{port}` to find process IDs, then `kill -9 {PID}`.
- On Windows, it runs `netstat -ano | findstr :{port}` to find process IDs, then `taskkill /PID {PID} /F`.
- It handles empty ports, invalid input, multi-PID scenarios, and permission errors with clear output.

## Platform Support

| Platform | Supported |
| --- | --- |
| macOS | ? |
| Linux | ? |
| Windows | ? |

## Contributing

1. Fork the repository.
2. Create a feature branch.
3. Commit your changes.
4. Open a pull request.

## License

MIT