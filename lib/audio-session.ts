interface AudioSession {
  type: string;
}

// An iPhone otherwise switches its sound mode each time one of two sound sources pauses, which can stall both
export function keepPlaybackSession(): () => void {
  const session = (navigator as Navigator & { audioSession?: AudioSession }).audioSession;
  if (!session) return () => {};
  const previous = session.type;
  session.type = "playback";
  return () => {
    session.type = previous;
  };
}
