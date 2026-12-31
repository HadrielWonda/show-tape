'use client';

import type { ReactElement } from 'react';
import { SIDES } from '../demos/tracks';
import { TrackRow } from './track-row';
import { useReadiness } from './use-readiness';

/** Both sides of the tape. */
export function TrackList(): ReactElement {
  const readinessOf = useReadiness();
  const isOffline = readinessOf('').state === 'offline';
  return (
    <>
      {isOffline ? (
        <p className="notice" role="status">
          The live demos are not running. Start everything with <code>npm run demo</code>.
        </p>
      ) : null}
      {SIDES.map(({ letter, title, tracks }) => (
        <section key={letter} className="side" aria-labelledby={`side-${letter}`}>
          <h2 id={`side-${letter}`}>
            <span className="side-letter">{letter}</span> {title}
          </h2>
          <ol className="tracks">
            {tracks.map((track, index) => (
              <TrackRow
                key={track.id}
                code={`${letter}${String(index + 1)}`}
                track={track}
                readiness={readinessOf(track.id)}
              />
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}
