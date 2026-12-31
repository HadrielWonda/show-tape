import { RUNNER_URL } from '../../../../demos/runner';
import { isTrack } from '../../../../demos/tracks';

interface DemoContext {
  readonly params: Promise<{ readonly id: string }>;
}

/** Runs one demo and passes its events on as they happen. */
export async function POST(request: Request, { params }: DemoContext): Promise<Response> {
  const { id } = await params;
  if (!isTrack(id)) return new Response('No such demo', { status: 404 });
  const body = await request.text();
  const answer = await fetch(`${RUNNER_URL}/${id}`, { method: 'POST', body }).catch(() => undefined);
  if (!answer) return new Response('The demos are not running', { status: 503 });
  return new Response(answer.body, { headers: { 'content-type': 'application/x-ndjson' } });
}
