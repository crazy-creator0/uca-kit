# UCA Kit

**Makes your AI coding assistant plan first, test its work like a user, attack its own app, and say what it did not check.**

[![CI](https://github.com/crazy-creator0/uca-kit/actions/workflows/npm-cli.yml/badge.svg)](https://github.com/crazy-creator0/uca-kit/actions/workflows/npm-cli.yml)

Plain text rules and small scripts that you put into your project folder. They work with Claude Code, Cursor, Copilot, Gemini CLI, Codex, OpenCode, Windsurf and others. No account, no dependencies and no install-time scripts.

**[Watch it make an app](https://crazy-creator0.github.io/uca-kit/#watch)** (a minute and a half, with captions and full text).

## Start in one minute

You need [Node.js](https://nodejs.org) 18 or newer. In your project folder:

```bash
npx --yes github:crazy-creator0/uca-kit init .
```

Pick your tool from the list (yours is not there: `npx --yes github:crazy-creator0/uca-kit init . --platform generic`). Then open the project in it and ask, in your own words:

> Make a booking app for my yoga studio.

The assistant shows a plan and waits. Say "go ahead" and it builds, tries the app like a user, and tells you what works and what it did not check.

## Five words you can say

| Say | What happens |
|---|---|
| `uca-check` | Checks your app now and tells what works |
| `uca-audit` | Reads the whole project and reports what is risky. Changes nothing |
| `uca-security` | Attacks a copy of your app and closes the holes. Asks before a big fix |
| `uca-notes` | Saves short notes on the project for the next session |
| `uca-help` | Shows this list |

## Which size

| Size | For |
|---|---|
| `lite` | Small local models. Only the short rules and `uca-notes` |
| `standard` | Everyone else. This is the default |
| `max` | Tools that can start more agents. Costs more |

Add it to the command, for example `--tier lite`.

## Read this first

- **Not a guarantee.** A model can ignore instructions. The scripts are checks you can run yourself.
- **Benchmarked on one model, and it costs more.** With Claude Haiku the kit needed about twice the tool calls of the plain assistant (57.7 against 25.7), with the same number of apps right at the first try: [results](benchmarks/agent-eval/v0.4-benchmark/RESULTS.md). Beside a common spec-first flow it took less than half of the calls (25 against 66), and in the last two of four rounds got no more apps right: [results](benchmarks/agent-eval/v0.5.3-flow-sparring/RESULTS.md). Later runs are in the [guide](docs/GUIDE.md#what-to-know-first).
- **Not tested on every tool.** See [which ones](docs/TOOL-COMPATIBILITY.md).
- **It keeps your files.** To see first what it would write: `npx --yes github:crazy-creator0/uca-kit init . --dry-run`. For a fixed version: `npx --yes github:crazy-creator0/uca-kit#v0.5.3 init . --platform generic`.
- Git is recommended, but it is not required to keep working locally.

## More

[Guide: all options and checks](docs/GUIDE.md) · [Changes](CHANGELOG.md) · [Status and roadmap](docs/STATUS-AND-ROADMAP.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Report a problem](https://github.com/crazy-creator0/uca-kit/issues)

## License

[Apache License, Version 2.0](LICENSE), starting with v0.2.0. v0.1.0 and v0.1.1 were published under the MIT License. If you share the kit or a work built on it, keep the credit in [NOTICE](NOTICE).

Written by Crazy Creators. Not affiliated with, endorsed by, or sponsored by the products named here; their names belong to their owners.
