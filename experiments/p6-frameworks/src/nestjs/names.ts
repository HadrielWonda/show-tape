import { accessTag } from '@showtape/p2-commerce/provider-app';
import { PAYSTACK } from '@showtape/p2-commerce/providers';

/** Resources that earlier experiments made in the shared product. */
export const CHARGE = { app: accessTag(PAYSTACK), action: 'charge' } as const;
export const DATABASE = 'showtape_postgres';
export const ORDERS = 'showtape_e13_orders';
export const CACHE = 'showtape_catalogue_cache';
export const SESSION = 'showtape_customer';
export const PAID = 'showtape_rabbitmq:showtape_order_paid';
export const EMAIL_QUOTA = 'showtape_email_split';
export const CHECKOUT_LIMIT = 'showtape_checkout_limit';
