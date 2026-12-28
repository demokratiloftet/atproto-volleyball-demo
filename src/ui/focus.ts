import { type RefObject, useEffect, useRef } from "react";

/**
 * For a button that opens something in its place, such as a form: when `open`
 * goes back to false, focus returns to the button, so the keyboard and screen
 * readers carry on from where they were. Not on the first render. Put the
 * returned ref on the button.
 */
export function useReturnFocus<T extends HTMLElement>(
  open: boolean,
): RefObject<T | null> {
  const button = useRef<T>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) button.current?.focus();
    wasOpen.current = open;
  }, [open]);
  return button;
}
