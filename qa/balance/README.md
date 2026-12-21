# Kingdoms offline balance lab

This lab plays accelerated games **using the authoritative multiplayer engine**, not a separate economy/combat approximation. Every construction, innovation, council appointment, trade-partner selection, attack and transfer is submitted to the real command validator. Normal time advancement resolves recruitment, resources, growth, raids, movement, combat, territory and victory. No server, API, credentials, accounts or real campaign slots are used.

## Run

From the repository root, Node.js 22+:

```sh
node --test qa/balance.test.mjs
node qa/balance/run.mjs --blocks 6 --controls 16 --workers 8 --out /tmp/kingdoms-balance
```

This example runs **208 campaigns**: 6 randomized world-seed blocks × 6 strategy rotations × 4 map sizes = 144 mixed campaigns, plus 16 identical-policy mirror games per map = 64. Use `--help` for options; the default run is 128 campaigns. Each block gives every strategy exactly one exposure to every seat, including duplicate strategies on the 8-player map. Randomized action order is independent of the world's seeded RNG. Mirror games use only the balanced strategy, isolating seat performance more directly.

The default uses 1,500 VP, 6-hour decision intervals, 720-hour (30-day) time cap, all four current maps (3/5/6/8), and default campaign settings. Change `--mirror-policy balanced|conqueror|economist|scholar|defender|victory|all` and `--trade-ties alphabetical|random` for starting-position sensitivity tests (random mode uses the independent bot RNG to break equally valued trading partnerships). Change `--target 1000|1500|2000`, `--maps 3,5,6,8`, `--seed`, `--interval`, `--max-hours`, `--blocks`, `--controls`, `--workers` and `--out` for controlled experiments. For quick checks: `--maps 3 --blocks 1 --controls 1 --max-hours 24 --workers 2`. GitHub Actions also has a manually dispatchable **Offline balance playtest** workflow.

## Policies

- **Conqueror:** prioritizes recruitment, Warfare, Logistics and conquest.
- **Economist:** two trading ambassadors, trade posts and economic sites; reinvests in recruitment.
- **Scholar:** Lore Master, academies and military/utility innovations.
- **Defender:** Warmaster, Royal Steward, larger garrisons, fortifications and Defensive Tactics; still seeks Circles.
- **Victory seeker:** prioritizes early Circles of Power, rapid movement and recruitment over other captures.
- **Balanced:** diversifies growth, gold, knowledge and recruitment, reacts to food shortages and enemies.

All are heuristic policies, not optimized or learning agents. They use own garrisons, income, research and resources; public ownership, population, neutral garrisons and VP; and only detected enemy orders. Rival garrisons, research and fortifications are estimated, not read. No competitive diplomacy, human negotiation, sleep schedules, or hidden intelligence cheats. All share the same planning interval and action caps (up to 4 builds, 3 research choices and 2–5 military orders per decision, subject to engine validation). Policies and estimates live in `simulator.mjs`, kept separate from actual rules. Review profiles before attributing results to balance rather than policy competence.

## Outputs and interpretation

- `PREFIX.json`: options, summary, per-match/per-realm outcomes, milestone snapshots at days 1/3/7/14 (before game end), completed outcomes, actions and losses.
- `PREFIX.summary.json`: strategy wins/exposures, map durations and seat outcomes by mixed/mirror group, day-seven medians and association of early Circle/VP leadership with victory.
- `PREFIX.csv`: one row per kingdom per campaign, ready for analysis. On an interrupted/failed run, the partial JSONL file preserves completed campaigns; it is removed after a successful run. Restarting with the same output prefix overwrites the partial file.
- Win rates use total exposures, including capped campaigns as non-wins. Exact victory ties share one win. Never call the capped leader a winner. Durations exclude capped games. First Circle capture times derive from authoritative battle reports. Day-seven metrics only include games still running at that milestone.
- **Interpret results as screening evidence**, not proven human-equivalent win rates. Mutate policy settings or game balance on a separate branch, keep the same schedule/seeds for comparisons, and rerun. Mirror starts reduce strategy confounding but small samples and seed variance remain. A rapid capture or lead is a correlation, not causation. No automatic changes are applied to the live game.

See [baseline results](../../docs/balance/README.md) (dated reports and raw CSV).
