/** Where a provider delivers webhooks and how it signs them. */
export interface WebhookConfig {
  readonly url: string;
  /** Returns the signature headers for a raw body. */
  readonly sign: (rawBody: string) => Readonly<Record<string, string>>;
}
