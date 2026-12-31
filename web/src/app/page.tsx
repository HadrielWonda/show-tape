import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactElement } from 'react';
import './home.css';
import { Cassette } from './store/cassette';
import './store/store.css';
import { TrackList } from './track-list';

export const metadata: Metadata = { title: 'ShowTape: see Ductape run a shop' };

/** The welcome: what this is, the shop, and the live demos. */
export default function HomePage(): ReactElement {
  return (
    <main className="home">
      <header className="hero">
        <div>
          <h1>See Ductape run a shop</h1>
          <p>
            ShowTape sells blank cassettes, and Ductape does the work behind the counter. Buy a tape, or press
            play on a track to watch it handle one job. Every call is live.
          </p>
          <div className="hero-actions">
            <Link className="action" href="/store">
              Buy a tape
            </Link>
            <a href="#side-A">See the live demos</a>
          </div>
        </div>
        <Cassette product={{ name: 'Ductape, live', label: 'signal' }} />
      </header>
      <TrackList />
    </main>
  );
}
