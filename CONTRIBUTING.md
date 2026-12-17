# Working on Island

Island has two people on it. Paul owns the game. He decides what goes in, reviews every change and merges it. Caroline writes code and opens pull requests for Paul to review. Both of you work with Claude Code, so the context Claude needs is written down in this repo instead of living in anyone's head.

## Before you write code

1. Read `CLAUDE.md`. Claude Code loads it on its own, but read the top of it yourself once.
2. Read `docs/HISTORY.md`. It is the story of the game so far: what was tried, what Paul kept, what he threw out and why.
3. Read `docs/TASTE.md`. It lists the design and writing rules Paul has given across his projects. A change that works but breaks one of these will be sent back.
4. Then read the doc for the part you are touching. `docs/GAME_DESIGN.md` is the game loop, `docs/LOOP.md` is how focus time turns into rewards, and the `docs/DUNGEON_*` files cover the dungeons.

## Setting up

```bash
git clone https://github.com/pjeon18/island.git
cd island
npm install
npm run dev        # http://localhost:5600
```

The online features (sign-in, friends, gifts, trades, dungeon invites) need a `.env` file with three public Supabase and Turnstile values. Ask Paul for them directly. Never commit `.env`. Without it the game still runs, with the online part switched off.

Press ` in the game for the Cheats window. It can add focus time, bring visitors, change the hour, unlock islands and reset the save. `__island` in the browser console is the dev handle for the island, and `__dungeon` for a dungeon.

## The workflow

`main` is what players see. Every push to `main` deploys to https://pauljeon.org/island/ within a couple of minutes, so nothing reaches `main` without Paul.

1. **Start from a fresh main.**
   ```bash
   git switch main
   git pull
   git switch -c caroline/short-description
   ```
   Name branches `caroline/<what-it-does>`, for example `caroline/egg-nest-sounds`.
2. **Keep one change per branch.** A bug fix and a new feature go in separate pull requests, so Paul can say yes to one and not the other.
3. **Check it before you push.** `npm run build` must pass (it runs the type check too). Open the game and try the change yourself. For anything visual, take a screenshot.
4. **Push your branch and open a pull request into `main`.**
   ```bash
   git push -u origin caroline/short-description
   ```
   Then open the pull request on GitHub. Fill in the template: what changed, why, how you checked it, and a screenshot or short clip for anything visible.
5. **Paul reviews.** He may approve, ask for changes, or decide against it. GitHub won't let the pull request merge until he approves it and the build check passes.
6. **Paul merges.** After it merges, `main` deploys on its own. Delete your branch and start the next one from a fresh `main`.

If `main` moves while your pull request is open, update your branch with `git pull origin main` (or `git rebase origin/main` if you are comfortable with it) and push again.

## Decisions

Paul makes every product and design call. When a change needs a decision (a new mechanic, a balance number, a look, any player-facing words), write down the options with a recommendation in the pull request or in a note under `docs/`, and let Paul pick. Don't build a theme, story or names he hasn't asked for.

When a decision is made, record it where the next person will find it. Add a dated line to `docs/HISTORY.md` and update `CLAUDE.md` if it changes how the code works.

## Things that need Paul

- Anything under `supabase/`. The SQL runs on the live database, and only Paul runs it.
- Secrets, the deploy workflow (`.github/workflows/deploy.yml`) and the repository settings.
- The sprite licence. The Pokémon sprites are CC BY-NC 4.0, so `CREDITS.md` must stay complete, and the game can never have ads, donations or anything paid.
