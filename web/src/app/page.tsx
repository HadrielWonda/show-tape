import { redirect } from 'next/navigation';

/** The shop is the front door. */
export default function HomePage(): never {
  redirect('/store');
}
