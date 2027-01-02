# UCA Kit

**Makes your AI coding assistant plan first, test its work like a user, attack its own app, and say what it did not check.**

[![CI](https://github.com/crazy-creator0/uca-kit/actions/workflows/npm-cli.yml/badge.svg)](https://github.com/crazy-creator0/uca-kit/actions/workflows/npm-cli.yml)

Plain text rules and small scripts that you put into your project folder. They work with Claude Code, Cursor, Copilot, Gemini CLI, Codex, OpenCode, Windsurf and others. No account, no dependencies and no install-time scripts.

**[Watch it make an app](https://crazy-creator0.github.io/uca-kit/#watch)** (a minute and a half, with captions and full text). **[What to say, what to run, how to spend less](https://crazy-creator0.github.io/uca-kit/usage/)**.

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
- **With a small model it costs more.** 27 small apps with Claude Haiku, scored blind: beside the plain assistant the kit took about five times the tool calls (32 against 7), failed fewer security points (1 against 5), and was **not better at what the app must do**. Beside a common spec-first flow it took far fewer calls (32 against 235) for about the same apps: [results](benchmarks/agent-eval/v0.5.3-benchmark/RESULTS.md), [an earlier run](benchmarks/agent-eval/v0.4-benchmark/RESULTS.md). Later runs are in the [guide](docs/GUIDE.md#what-to-know-first).
- **Medium apps: about the same apps for about a tenth of the calls.** 4 apps per side with GPT-6.3 Astra against a common spec-first flow: 4 of 96 points failed against 6 (the lead we had asked for was missed), 21 calls against 202.5. Few apps, run by us: [results](benchmarks/agent-eval/v0.5.5-spec-flow/RESULTS.md).
- **Small apps on a stronger model: about level with the plain assistant.** 6 small apps per side with GPT-6.3 Astra (kit 0.5.4 before its last fixes): 1 of 66 points failed against 2, 11 calls against 11.5, security points 0 against 2. Too few to call a win: [results](benchmarks/agent-eval/v0.5.4-astra/RESULTS.md).
- **Not tested on every tool.** See [which ones](docs/TOOL-COMPATIBILITY.md).
- **It keeps your files.** To see first what it would write: `npx --yes github:crazy-creator0/uca-kit init . --dry-run`. For a fixed version: `npx --yes github:crazy-creator0/uca-kit#v0.5.5 init . --platform generic`.
- Git is recommended, but it is not required to keep working locally.

## More

[Guide: all options and checks](docs/GUIDE.md) · [Changes](CHANGELOG.md) · [Status and roadmap](docs/STATUS-AND-ROADMAP.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Report a problem](https://github.com/crazy-creator0/uca-kit/issues)

## License

[Apache License, Version 2.0](LICENSE), starting with v0.2.0. v0.1.0 and v0.1.1 were published under the MIT License. If you share the kit or a work built on it, keep the credit in [NOTICE](NOTICE).

Written by Crazy Creators. Not affiliated with, endorsed by, or sponsored by the products named here; their names belong to their owners.
