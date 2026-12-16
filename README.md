# Safe Prompt Check

Web game for Session 2 (Governance). Teams clean a made-up report, write a safe prompt, then hunt for leaks in four prompts. The last one comes from another team.

- Players open `/` on their phones, one for each table or one each (up to 120). The presenter opens `/host` and enters the PIN.
- The presenter starts each round. Rounds 1 and 2 last 3 minutes, round 3 lasts 2. Time running out does not end a round; the presenter does.
- Change the report, answers, round 3 prompts (`CASES`) or wording in `src/content.js`. Change round lengths in `src/worker.js` (`SECONDS`).
- Use made-up data only. "Reset game" deletes all teams, prompts and scores. Do this after every game.

## Put it online (Cloudflare free plan)

    npx wrangler login
    npx wrangler deploy
    npx wrangler secret put HOST_PIN

Choose a long PIN (12 or more characters), because the page is public. Until it is set, nobody can open the presenter screen.

## Try it on this computer

    npm run dev      then open http://localhost:8787 and http://localhost:8787/host
    npm test         in a second window; plays a full game and resets it

First run `npm install`, then create a file named `.dev.vars` with one line: `HOST_PIN=local-test-pin`. Git ignores this file. Never commit a real PIN.

## Take it offline after the workshop

    npx wrangler delete
