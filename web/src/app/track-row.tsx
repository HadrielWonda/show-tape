'use client';

import { useState, type ReactElement } from 'react';
import type { DemoEvent } from '../demos/demo-events';
import type { Track } from '../demos/tracks';
import { useDemo } from './use-demo';
import type { Readiness } from './use-readiness';

interface TrackRowProps {
  readonly code: string;
  readonly track: Track;
  readonly readiness: Readiness;
}

const STATES: Readonly<Record<Readiness['state'], string>> = {
  ready: 'Play',
  preparing: 'Getting ready',
  unavailable: 'Not set up',
  offline: 'Not running',
};

/** One demo: what it shows, a play button, and the story as it unfolds. */
export function TrackRow({ code, track, readiness }: TrackRowProps): ReactElement {
  const { events, isPlaying, play } = useDemo(track.id);
  const [input, setInput] = useState(track.message ?? track.choices?.[0] ?? '');
  return (
    <li className="track">
      <span className="track-code">{code}</span>
      <form
        className="track-body"
        onSubmit={(submit) => {
          submit.preventDefault();
          void play(input);
        }}
      >
        <div className="track-words">
          <h3>{track.title}</h3>
          <p>{track.why}</p>
        </div>
        <PlayButton title={track.title} isPlaying={isPlaying} isReady={readiness.state === 'ready'}>
          {events.length > 0 ? 'Play again' : STATES[readiness.state]}
        </PlayButton>
        <TrackInput track={track} value={input} onChange={setInput} />
      </form>
      <span className="track-feature">{track.feature}</span>
      {readiness.reason ? <p className="track-reason">{readiness.reason}</p> : null}
      <Story events={events} />
    </li>
  );
}

function PlayButton({
  title,
  isPlaying,
  isReady,
  children,
}: {
  readonly title: string;
  readonly isPlaying: boolean;
  readonly isReady: boolean;
  readonly children: string;
}): ReactElement {
  return (
    <button className="play" type="submit" disabled={!isReady || isPlaying}>
      <i className={isPlaying ? 'play-reel turning' : 'play-reel'} aria-hidden="true" />
      {isPlaying ? 'Playing' : children}
      <span className="visually-hidden">: {title}</span>
    </button>
  );
}

function TrackInput({
  track,
  value,
  onChange,
}: {
  readonly track: Track;
  readonly value: string;
  readonly onChange: (value: string) => void;
}): ReactElement | null {
  if (track.message)
    return (
      <label className="track-message">
        Customer’s message. Try your own.
        <textarea
          value={value}
          rows={3}
          maxLength={500}
          required
          onChange={(change) => {
            onChange(change.target.value);
          }}
        />
      </label>
    );
  if (!track.choices) return null;
  return (
    <fieldset className="track-choices">
      <legend className="visually-hidden">Choose one</legend>
      {track.choices.map((choice) => (
        <label key={choice}>
          <input
            type="radio"
            name={track.id}
            checked={choice === value}
            onChange={() => {
              onChange(choice);
            }}
          />
          {choice}
        </label>
      ))}
    </fieldset>
  );
}

/** What happened, line by line, then how it ended. */
function Story({ events }: { readonly events: readonly DemoEvent[] }): ReactElement {
  return (
    <div className="story" aria-live="polite">
      {events.length > 0 ? (
        <ol>
          {events.map(({ at, step, outcome, failure }, index) => (
            <li key={index} className={outcome ? 'outcome' : failure ? 'failure' : undefined}>
              <span className="story-time">{(at / 1000).toFixed(1)} s</span>
              <span>{step ?? outcome ?? `This did not work just now. ${failure ?? ''}`}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
