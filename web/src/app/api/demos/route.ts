import { RUNNER_URL } from '../../../demos/runner';

export const dynamic = 'force-dynamic';

/** Which demos are ready. 503 when the runner is not up. */
export async function GET(): Promise<Response> {
  const answer = await fetch(RUNNER_URL, { cache: 'no-store' }).catch(() => undefined);
  if (!answer) return Response.json([], { status: 503 });
  return Response.json(await answer.json());
}
