# ⛩️ Torii Burn Bot

The bot that buys and burns **$TORII** on Robinhood Chain. It is open source so anyone can check how burns work.

| | |
|---|---|
| Token | `0x9fb8d6bddd6965b6e7e5e530f7b6bc812b930119` |
| Burn bot wallet | `0x3b5FA3C5317B642Ed206e74e5C2d5eD51d850C3f` |
| Burn address | `0x000000000000000000000000000000000000dEaD` |
| Chain | Robinhood Chain (chain id 4663) |
| Runs on | Cloudflare Workers (hourly cron) |

Live status: https://torii-autoburn.gkocabas12.workers.dev/status
All burns: https://usetorii.trade/burn

## How it works

1. A share of creator fees (**1/3**) is sent to the burn bot wallet.
2. At the scheduled hours (06:00, 12:00, 18:00 UTC) the bot checks its ETH balance.
3. If it has at least `MIN_BURN_ETH`, it buys $TORII on the Pons curve and sends it **straight to the dead address** (the buy's recipient is `0x…dEaD`, so the tokens never sit in a wallet).
4. Before sending, it simulates the trade and refuses to go through if slippage is above the limit.
5. The amount burned is measured from the dead address balance before and after, not guessed.

The bot only ever holds a small amount of ETH for gas. It has no function to send $TORII anywhere except the dead address.

## Files

| File | What it is |
|---|---|
| `worker.src.js` | The worker: schedule, status page, buy-and-burn logic |
| `evm.js` | Minimal EVM helpers (keccak, signing, RLP) with no dependencies |
| `build.mjs` | Joins both into one file for Cloudflare |
| `torii-autoburn.js` | The exact single file that is deployed |
| `e2e.mjs`, `mock.mjs` | End-to-end tests against a mock chain |

Check that the deployed file matches the source:

```
npm run build
diff <(tail -n +2 torii-autoburn.js) <(tail -n +2 dist/torii-autoburn.js)
```

(The first line is only a build date.)

## Run the tests

```
npm test
```

Node 18+ is enough. There are no npm dependencies.

## Settings

All secrets live in Cloudflare Worker settings, **never in this repo**.

| Variable | Meaning |
|---|---|
| `BURN_PK` | Secret. Private key of the dedicated burn wallet only |
| `RPC_URL` | Robinhood Chain RPC |
| `CURVE` | Pons curve of $TORII (until graduation) |
| `RUN_KEY` | Secret. Password for the manual `/run` trigger |
| `MIN_BURN_ETH` / `MAX_BURN_ETH` | Min / max ETH per scheduled burn (default 0.004 / 0.2) |
| `GAS_RESERVE_ETH` | ETH always kept for gas (default 0.0004) |
| `SLIPPAGE_BPS` | Max slippage vs simulation (default 300 = 3%) |
| `BURN_HOURS` / `BURN_TZ` | When scheduled burns may run |
| `PAUSED` | `1` stops everything |

Dev buy-and-burns use the same `/run` path with a fixed ETH amount, and are labeled **DEV** on the burn page.

## License

MIT
