# Start using Frosty Studio

[Project overview](../README.md) · [Agent runbook](../AGENT-INSTRUCTIONS.md)

Frosty has two independent parts: the Image Studio and an optional MCP companion.
Start with one; add the other when you need it. Clone the source before following any guide:

```sh
git clone https://github.com/nevenhsu/frosty.git
cd frosty/frosty-vl
```

The repository root holds the launchers and, once installed, the runtime folders;
the code is in `frosty-vl/`. All commands in the guides run from `frosty-vl/`
unless stated otherwise.
Use a persistent output directory and keep a record of your paths and engine ports.

## Pick a path

| I want to… | Follow | Prerequisites | Successful result |
| --- | --- | --- | --- |
| Create and edit with Qwen Image 2.1 on an Apple Silicon Mac | [macOS Turbo setup](docs/MACOS-TURBO-SETUP.md) | macOS on Apple Silicon, about 20 GB free | `/image` renders and downloads a PNG |
| Create and edit with Qwen Image 2.1 on Windows | [Windows Image setup](docs/WINDOWS-IMAGE-SETUP.md) | Git, Python 3.12, NVIDIA driver/CUDA-compatible PyTorch, local model storage | `/image` renders and downloads a PNG |
| Let my assistant use an existing Studio | [MCP setup](MCP.md) | Python 3.10+, a reachable Studio URL, an MCP-capable client | Client lists 10 tools and `frosty_status` reports the expected engine |
| Ask an agent to install it | [Agent instructions](../AGENT-INSTRUCTIONS.md) | The machine/connection and desired components | A verified setup report with URLs, paths and limits |

On a Mac, `Frosty Setup.app` downloads and verifies the Turbo models for you; on
Windows you download the models yourself. MCP can run on macOS, Linux or Windows
without a local GPU; this does not establish native model support on each OS.

## Before downloading

For Image, the tested snapshots contained about **33.1 GB** for the base model
and **37.7 GB** for both optional enhancers combined, in decimal units. Leave
additional room for the Python environment, download cache and outputs. These are
checkpoint sizes, not RAM or VRAM requirements. Inspect current file sizes when
choosing a different revision.

The Image NF4 path was tested with 16 GB VRAM on an RTX 4080. Large canvases and
many references can exceed capacity. Start with a single 512-pixel image and add
features incrementally. No minimum system-RAM guarantee has been established.

## Remote use

Start on loopback. For SSH access, run this on the client machine, replacing the
host and user with your actual SSH target:

```sh
ssh -N -L 8890:127.0.0.1:8890 user@your-host
```

Open `http://127.0.0.1:8890` on that client. For an existing WireGuard connection,
bind Studio to the host's actual WireGuard address and restrict access to intended
peers. The setup guides do not create a VPN or public firewall opening. Studio
and the raw render API have no built-in authentication or tenant isolation.

MCP stdio needs no new port. Optional MCP HTTP on `8891` requires its own bearer
token for a non-loopback private bind. That token does not protect Studio or the
render engine; see [MCP networking](MCP.md#optional-http-listener-over-a-private-network).

## Let an agent help

Paste this into your assistant, supplying the bracketed values:

> Install Frosty Studio from https://github.com/nevenhsu/frosty on
> [machine/OS]. Read AGENTS.md and AGENT-INSTRUCTIONS.md (both at the repo root) first. I want
> [Image / MCP only / both]. My existing Studio is [URL or none],
> models are [paths or download sources], and I connect via [local / VPN / SSH].
> Use [storage directory]. Inspect prerequisites, use isolated environments,
> preserve my current files and settings, and verify the browser or MCP client
> path. Report missing information before making dependent changes.

For a problem after setup, use [Troubleshooting](docs/TROUBLESHOOTING.md).
