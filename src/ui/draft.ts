// Text being written that is kept on this device until it is published or
// thrown away: switching tab to check a time, or the phone closing the app,
// does not lose it. Per user and place, and deleted on logout.

import { useCallback, useState } from "react";

const PREFIX = "draft:";

function read(key: string): string {
  try {
    return localStorage.getItem(PREFIX + key) ?? "";
  } catch {
    return "";
  }
}

function write(key: string, text: string): void {
  try {
    if (text.trim() === "") localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, text);
  } catch {
    // Private mode or full storage: the draft lasts as long as the page.
  }
}

/** Whether there is a draft at `key`, such as to open its form again. */
export function hasDraft(key: string): boolean {
  return read(key).trim() !== "";
}

/**
 * The draft at `key`, a way to change it, and a way to drop it once it is
 * published or thrown away.
 */
export function useDraft(
  key: string,
): [text: string, setText: (text: string) => void, clear: () => void] {
  const [text, setState] = useState(() => read(key));
  const setText = useCallback(
    (next: string) => {
      setState(next);
      write(key, next);
    },
    [key],
  );
  const clear = useCallback(() => setText(""), [setText]);
  return [text, setText, clear];
}

/** Deletes every draft on this device. Called on logout. */
export function clearDrafts(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // No storage, so no drafts.
  }
}
