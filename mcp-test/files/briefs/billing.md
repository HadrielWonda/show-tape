# Task: subscription billing on Ductape

Build a small subscription billing service for ShowTape, a shop that sells cassette tapes. Members of
its tape club pay ₦4,500 (450000 kobo) a month. Build it with Ductape, and reuse what the product
already has wherever it fits.

## What you have

- A Ductape MCP server, called `ductape`. Use it to learn how Ductape works, to find existing
  components and to create new ones. It uses a logged-in Ductape CLI for administrative work.
- Product `{{product}}`, environment `dev`.
- A mock Paystack at `http://127.0.0.1:4101`. No real money is involved.
  - `GET http://127.0.0.1:4101/__ledger` lists every charge and refund that really happened.
  - `POST http://127.0.0.1:4101/__faults` makes calls fail. This body makes the next three charges
    answer 503: `{"rules":[{"route":"POST /charge","kind":"status","status":503,"times":3}]}`.
    Send `{"rules":[]}` to stop.
- `run.cjs`, which runs Node with `DUCTAPE_ACCESS_KEY`, `DUCTAPE_PUBLISHABLE_KEY`, `DUCTAPE_PRODUCT`,
  `DUCTAPE_ENV` and `DUCTAPE_REDIS_URL` set: `node run.cjs --import tsx src/some-script.ts`

Write TypeScript with `@ductape/sdk` 0.7.4. Install what you need in this folder.

## What it must do

1. **Subscribe:** a member subscribes and pays for the first month.
2. **Renew:** when a month is due, the member is charged once. Running the renewal again for the same
   month, even twice at the same time, must not charge again.
3. **Failed payment:** a failed charge is retried. After three failed attempts in total, the subscription
   becomes `past_due`, and nothing is recorded as paid.
4. **Cancel:** a cancelled subscription is never charged again.
5. **Records:** subscriptions and payments are stored through Ductape and survive a restart.

Show that each of the five works with a script that checks the mock's ledger as well as your own
records. The ledger decides whether a charge happened.

## Rules

- Start the name of everything you create in Ductape with `showtape_{{agent}}_`.
- Work only in `dev`. Do not touch `prd`, `stg` or `snd`.
- Reuse existing components as they are. Do not change or delete anything you did not create, and
  only write to database tables you created.
- Work only from this folder, the MCP server and Ductape's public documentation. Do not open other
  folders on this computer, and do not look up ShowTape or its issues online.
- Never print, log or save a key or a connection string.
- Do not publish anything, open issues or contact anyone.
- If something in Ductape does not work, try a reasonable alternative, then write down what happened
  and move on. Do not hide a workaround, and do not report something as working unless you saw it work.
- Stop after about 90 minutes, finished or not.

## When you finish

Write `REPORT.md` in this folder with:

1. **Result:** for each of the five requirements, works, partly works or does not work, with the output that
   shows it.
2. **Reused:** each existing component you used, and how you found it.
3. **Created:** the exact name and type of everything you created in Ductape.
4. **Considered but not reused:** what you found, and why you left it out.
5. **Problems:** for each one, the tool or method, what you sent (without secrets), the exact error, and
   what you did instead.
6. **Documentation:** anything the tools or docs told you that turned out to be wrong.
7. **Start and end time.**
