# Bring your own keys

ShowTape runs against mock providers and free cloud tiers. This page says where each value in `.env.local` comes from, and how to swap a mock for the real provider's sandbox.

Copy `.env.example` to `.env.local` first. That file is git-ignored; never commit real values.

## Services

| Variables | Where to get them | Needed for |
|---|---|---|
| `DUCTAPE_ACCESS_KEY`, `DUCTAPE_WORKSPACE`, `DUCTAPE_PUBLISHABLE_KEY` | Ductape Workbench, workspace, Tokens | everything |
| `DUCTAPE_PRODUCT` | the product's tag, `workspace:product`, after creating a product | everything |
| `DATABASE_URL` | [Neon](https://neon.tech), project, Connect. Create the databases `showtape_dev`, `showtape_stg` and `showtape_prd`, and run `CREATE EXTENSION vector` in the default one | databases, payments, the shop, pgvector |
| `REDIS_URL` | [Upstash](https://upstash.com), database, Connect, the `rediss://` TCP address | jobs, rate limits, cache |
| `CLOUDAMQP_URL` | [CloudAMQP](https://www.cloudamqp.com), instance, AMQP details, the `amqps://` address | events |
| `CLOUDINARY_URL` | [Cloudinary](https://cloudinary.com), Settings, API Keys | storage |
| `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, `NEO4J_DATABASE` | [Neo4j AuraDB](https://neo4j.com/product/auradb/), offered once when the instance is created | graph, warehouse |
| `GROQ_API_KEY` | [Groq](https://console.groq.com/keys) | models, agents |

Free Cloudinary accounts store PDFs but do not deliver them. To open the invoices by URL, turn on "Allow delivery of PDF and ZIP files" under Settings, Security.

## From a mock provider to the real one

The mocks speak the real providers' paths and response shapes for the calls ShowTape makes, so only configuration changes.

**Paystack**

1. Get a test key (`sk_test_...`) from the [Paystack dashboard](https://dashboard.paystack.com/#/settings/developers).
2. Set `PAYSTACK_SECRET_KEY` to it. The shop checks webhook signatures with this key.
3. In `experiments/p2-commerce/src/setup/providers.ts`, set the base URL to `https://api.paystack.co`, and add an `Authorization: Bearer ...` header to the actions. Keep the key in a Ductape secret, not in the file.
4. In the Paystack dashboard, set the webhook URL to your public address followed by `/api/webhooks/paystack`.

Paystack's real `/charge` also needs the buyer's email and a payment method, which the mock leaves out. For a hosted payment page, use `/transaction/initialize`.

**Email**

`experiments/p2-commerce/src/notifications.ts` registers an SMTP server. Change its host, port and login to your provider's. Only the .NET SDK really sends email in the versions tested ([#57](https://github.com/Ductape-LLC/ductape-emails/issues/57)).

**SMS**

Ductape sends SMS only through real providers such as Twilio. There is no base URL to change, so the SMS mocks work only as Ductape apps, not as notifications.
