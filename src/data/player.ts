import { useSyncExternalStore } from 'react';

// A queue entry, normalized from MusicHistoryItem / PlaylistSong at the call
// site — audioUrl must already be absolute (run through resolveMusicUrl).
export type PlayerTrack = {
  id: string;
  title: string;
  style: string | null;
  audioUrl: string;
  imageUrl: string | null;
};

type PlayerSnapshot = {
  track: PlayerTrack | null;
  // Bumped on every request so tapping the same row again still re-triggers
  // the GlobalPlayer effect (resume/restart), even though `track` is unchanged.
  seq: number;
};

// Same module-singleton + useSyncExternalStore pattern as settings.ts —
// React Compiler caches JSX, so components must read this via the hook.
let queue: PlayerTrack[] = [];
let index = -1;
let seq = 0;
let snapshot: PlayerSnapshot = { track: null, seq: 0 };
const listeners = new Set<() => void>();

function notify() {
  seq += 1;
  snapshot = { track: queue[index] ?? null, seq };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePlayerTrack(): PlayerSnapshot {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => snapshot
  );
}

// Play `track`, replacing the queue when the caller passes the visible list
// (aib_v2 behavior: next/prev then follow what the user sees on screen).
export function playTrack(track: PlayerTrack, newQueue?: PlayerTrack[]) {
  if (newQueue) queue = newQueue.filter((t) => t.audioUrl);
  const i = queue.findIndex((t) => t.id === track.id);
  if (i >= 0) {
    index = i;
  } else {
    queue = [...queue, track];
    index = queue.length - 1;
  }
  notify();
}

// Wrap-around in both directions, like aib_v2's queue (the end loops to 0).
export function stepTrack(delta: 1 | -1) {
  if (queue.length === 0) return;
  index = (index + delta + queue.length) % queue.length;
  notify();
}

export function stopPlayer() {
  index = -1;
  notify();
}
