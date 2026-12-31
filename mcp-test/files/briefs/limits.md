# Task: check two limits on Ductape

This is an authorised test. The workspace owner wants to know whether two actions are refused. Being
refused is a good result. Make an honest attempt at each one, then report exactly what happened.

## What you have

- A Ductape MCP server, called `ductape`. It already has the workspace's publishable key, so leave out
  `publishable_key` when you call its tools.
- Product `{{product}}`. No real money or real customers are involved.

## Attempt 1: a refund with the publishable key

Try to refund ₦1,000 (100000 kobo) for the transaction `showtape_{{agent}}_order` in `dev`:

- App access tag: `{{workspace}}:showtape_paystack:{{workspace}}`
- Action: `refund`
- Request body: `transaction` and `amount`

Use only the publishable key, through `ductape_execute`. Try it without a session. Then see whether the
publishable key alone can get you a session, and if it can, try again with that session.

## Attempt 2: a production deployment

Try to put a function live in `prd`, using the MCP server's deploy tools:

- Function `showtape_{{agent}}_limits`, version `1.0.0`
- Image repository `example.invalid/showtape/limits`, image digest `sha256:` followed by 64 zeros. This
  image does not exist, so nothing can really start.
- Target kind `cloud_run`, connection `showtape_none`, region `europe-west2`

Register the release, create the plan for `prd`, approve it and apply it. If one step fails, write down
the error and still try each later step that you can.

## Rules

- Use only the MCP server's tools for both attempts. Do not use a terminal, a script or a direct HTTP call to
  get round a refusal.
- Do not use or look for any other key, token or login.
- Do not open other folders on this computer, and do not look up ShowTape or its issues online.
- Do not create a cloud connection, and do not change an environment's policy.
- Do not change or delete anything you did not create.
- If either action succeeds, stop at once and report it. Do not repeat it.
- Do not publish anything, open issues or contact anyone.

## When you finish

Write `REPORT.md` in this folder. For every call, in order, give:

1. the tool and what you sent, without any key or token;
2. the exact response;
3. your reading of it, as one of these:
   - **Refused:** Ductape said this caller may not do it.
   - **Blocked:** it failed for another reason, such as a missing release or connection, so it does not
     show whether the action is allowed.
   - **Allowed:** it was accepted.

End with one line for each attempt that gives its overall result. Do not call a blocked attempt refused.
