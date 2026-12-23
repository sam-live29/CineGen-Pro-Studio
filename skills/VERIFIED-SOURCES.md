# Verified External Ecosystem Sources (Audit Log)

This repository **does not** copy or bundle unverified third-party skill dumps or incompatible external code. Below is a verified metadata audit (checked via the public GitHub API on **2026-12-23**) of prominent public AI video skill/prompt repositories, documenting licensing and compatibility with this repo's **`MITNC-1.0`** and **Google AI Studio-only** policies.

| Repository | Stars | License | Last Push | Compatibility Note |
| --- | --- | --- | --- | --- |
| `Vincentwei1021/video-shotcraft` | 28,602 | `Apache-2.0` | 2026-12-23 | Permissive license, **not imported** — targets Claude Code / Remotion workflow; kept as external reference only. |
| `ai-boost/awesome-image-video-prompts` | 3,746 | `GPL-3.0` | 2026-12-22 | **Copyleft GPL-3.0 — incompatible** with MIT/MITNC-1.0 bundling. Do not copy into this repo. |
| `jnMetaCode/ai-shortfilm-prompts` | 634 | `MIT` | 2026-12-21 | Permissive license, **not imported** — packaged as a Claude Code plugin (`.claude-plugin/`, `CLAUDE.md`); external reference only. |
| `clonn/awesome-agent-video-skills` | 64 | `MIT` | 2026-10-10 | Permissive curated index of agent video skills; external reference only. |
| `vargHQ/awesome-ai-video-agents` | 18 | `MIT` | 2026-12-08 | Permissive curated directory of video APIs/MCPs/skills; external reference only. |

## Security & Hygiene Policy

1. **Verify before integrating:** Always inspect repository license (`MIT` / `Apache-2.0` vs `GPL-3.0` / unlicensed), maintenance status, and file contents for prompt-injection or unsafe scripts.
2. **Respect `MITNC-1.0` & `CONTRIBUTING.md`:** Do not import Claude-specific plugins or code generated outside Google AI Studio.
3. **Keep the repo lightweight:** Instead of dumping 1,000+ unvetted markdown files, this repo provides **18 clean native skills** under `skills/` and **1,056 executable video recipes** generated deterministically in `src/utils/recipeCatalog.ts` (~4 KB).
