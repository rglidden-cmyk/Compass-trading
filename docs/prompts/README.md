# Prompts for Claude Code

Paste one of these into Claude Code, opened in the compass-trading folder. Each saves and pushes after every step,
keeps a CHECKPOINT in `docs/PROGRESS.md`, and never deploys, publishes or contacts anyone without your approval.

| Prompt | Use it for |
| --- | --- |
| [SUPER_PROMPT_HOME.txt](SUPER_PROMPT_HOME.txt) | **The current one.** Train the algorithm on real data, build the strategy-verification product, and the 3D design pass. Paste it again after a stop; it continues from the checkpoint. |
| [3D_REDESIGN.txt](3D_REDESIGN.txt) | Only the design system and 3D scenes. |
| `archive-*` | Earlier prompts, kept for history. Don't use them: they're superseded. |

Before a session: `npm run sync` (or `git pull`), and check that `.env` has your keys.
To resume after a session stops: "Read the CHECKPOINT in docs/PROGRESS.md and continue docs/prompts/SUPER_PROMPT_HOME.txt from there."
