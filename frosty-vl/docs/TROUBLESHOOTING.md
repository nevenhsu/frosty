# Troubleshooting Frosty Studio

[Setup chooser](../GETTING-STARTED.md) · [Image setup](WINDOWS-IMAGE-SETUP.md) · [MCP](../MCP.md)

Start with the component that owns the error: browser/Studio, MCP companion,
render engine, or model files. Preserve the failed job's ID and error. Do not
reinstall every environment or redownload every model as the first response.

## Image setup and generation

| Symptom | Check and next step |
| --- | --- |
| `QwenImage21Pipeline` import fails | Use the interpreter from the Image environment and its pinned `requirements-image.txt`; older Diffusers builds may lack this pipeline |
| CUDA is unavailable | Check `nvidia-smi` and `torch.cuda.is_available()` using the same interpreter that starts the engine; verify driver and CUDA wheel compatibility |
| Engine health stays loading or shows an error | Read the engine terminal's first failure; verify the full local model directory, checkpoint revision and memory availability |
| Enhancer is “still downloading” | Its sibling folder must have the exact PE-T2I/I2I name, `system_prompt.txt`, and a UTF-8 `download-status.json` with `state: completed` written after checksum verification |
| Base-only setup fails when generating | Turn off the browser's default automatic enhancement checkbox until the appropriate enhancer is installed |
| Enhancement takes much longer than expected | On the 16 GB path, the engine unloads Image, loads PE, runs enhancement, then reloads Image for rendering; include checkpoint-switching time |
| CUDA out of memory | Inspect other GPU use; reduce output size, reference count/detail and variation count; disable reference context caching if necessary. Do not kill an unrelated workload |
| Editing rejects references | Use valid PNG/JPEG/WebP; at most ten inputs, or nine plus a mask; stay within the request size and pixel limits |
| Mask edit does not preserve the surrounding pixels | Enable the preservation option; the mask must match the first reference's dimensions. Preservation is compositing against the resized original |
| Negative prompt or guidance rejected | Negative prompts require true CFG above 1, and a true-CFG request must include the paired negative prompt; check the returned validation detail |
| Unexpected DWM strength | Check health and the active environment. Image DWM is optional; preserve existing defaults and omit MCP `dwm_scale` when you want the server default |

## Gallery

| Symptom | Check and next step |
| --- | --- |
| Jobs disappeared after restart | Job records/queues are memory-only. Check the persistent gallery for completed outputs; do not assume unfinished work resumed |
| Restore reports a conflict | It will not overwrite an existing file. Preserve both the active file and Trash item, and resolve the naming conflict deliberately |
| An item disappeared from Trash | Its image file was no longer inside `.frosty-trash` (for example, deleted in Finder), so Studio removed the entry and its metadata. Recover the image from your own backup |
| A `.png.json` file disappeared from the output folder | Its image was deleted or moved outside Studio, so the Gallery removed the leftover settings. Move both files together to keep them |

Restore through the Gallery's Trash view or the MCP tool. Do not manually remove
journals or metadata to hide a library error. Studio never purges
images from Trash on its own, and old outputs do not expire.

## MCP connection

| Symptom | Check and next step |
| --- | --- |
| Client cannot start the companion | Use absolute interpreter and launcher paths; confirm the interpreter has `requirements-mcp.txt`. Windows JSON needs escaped backslashes |
| Launcher waits with no output | Stdio is a protocol transport; the client must start/connect to it. Use `--help` for a human-readable CLI check |
| Tools exist, but engine discovery fails | `FROSTY_STUDIO_URL` must reach Studio `8890`, not the engine port. Test `/api/engines` from the companion machine |
| HTTP 401 | Match the client's Bearer token to `FROSTY_MCP_TOKEN`; a configured token also protects loopback |
| HTTP listener refuses to bind | Use a specific private address and a token of at least 24 characters. Wildcard/public binding is rejected |
| Download link fails on another device | The returned Studio URL must be reachable from that device as well as from the companion |
| Local image path is rejected | Enable only the needed folders in `FROSTY_MCP_INPUT_DIRS`. Paths refer to the companion's computer, with `;` separators on Windows and `:` on Unix |
| Image URL is rejected as a reference | Arbitrary URL fetching is unsupported. Use a gallery ID, data URL or allowed local path |
| Job ID returned but there is no image | Poll `frosty_job` and read the terminal status/error. Submission is not completion |

## Network and port map

Native Image: engine `127.0.0.1:8899`, Studio `127.0.0.1:8890`, ComfyUI `127.0.0.1:8188`
on macOS. Optional MCP HTTP uses `8891/mcp`; stdio uses no listener.

For remote use, verify both the server's chosen bind and the client's actual route
or tunnel. A VPN connection alone does not confirm permission to reach a particular
port. Do not “fix” a reachability issue by exposing an unauthenticated public port.

## Useful checks

Windows Image (PowerShell):

```powershell
nvidia-smi
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 8890,8891,8899 }
Invoke-RestMethod http://127.0.0.1:8890/api/engines | ConvertTo-Json -Depth 8
Invoke-RestMethod http://127.0.0.1:8890/api/images/health | ConvertTo-Json -Depth 8
```

macOS:

```bash
curl --fail http://127.0.0.1:8890/api/engines
curl --fail http://127.0.0.1:8890/api/images/health
```

For a support report, include commit/version, OS, GPU/driver, interpreter versions,
selected component, sanitized error, steps to reproduce and whether a disposable
small job succeeds. Remove tokens, private addresses, prompts, personal media and
sensitive paths before publishing logs. Do not attach `.env`.
