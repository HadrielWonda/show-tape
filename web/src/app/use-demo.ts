'use client';

import { useState } from 'react';
import { DemoEventReader, type DemoEvent } from '../demos/demo-events';

/** One demo on the page: what has happened so far, and how to play it. */
export interface Playback {
  readonly events: readonly DemoEvent[];
  readonly isPlaying: boolean;
  readonly play: (input: string) => Promise<void>;
}

/** Plays a demo and collects its events as they arrive. */
export function useDemo(id: string): Playback {
  const [events, setEvents] = useState<readonly DemoEvent[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const play = async (input: string): Promise<void> => {
    setEvents([]);
    setIsPlaying(true);
    await stream(id, input, (more) => {
      setEvents((before) => [...before, ...more]);
    }).catch(() => {
      setEvents((before) => [...before, { at: 0, failure: 'The connection to the demo was lost.' }]);
    });
    setIsPlaying(false);
  };
  return { events, isPlaying, play };
}

async function stream(
  id: string,
  input: string,
  onEvents: (events: readonly DemoEvent[]) => void,
): Promise<void> {
  const answer = await fetch(`/api/demos/${id}`, { method: 'POST', body: input });
  if (!answer.ok || !answer.body) throw new Error(`HTTP ${String(answer.status)}`);
  const events = new DemoEventReader();
  const reader = answer.body.pipeThrough(new TextDecoderStream()).getReader();
  for (let piece = await reader.read(); !piece.done; piece = await reader.read())
    onEvents(events.read(piece.value));
}
