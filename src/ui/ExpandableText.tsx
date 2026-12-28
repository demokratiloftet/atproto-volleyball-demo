import { Button, Paragraph } from "@digdir/designsystemet-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import styles from "./ExpandableText.module.css";

/**
 * Text cut to a few lines, with "Les mer" to show the rest, so a long post
 * does not fill a phone screen. Short text is shown whole, with no button.
 */
export function ExpandableText({ children }: { children: string }) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const text = useRef<HTMLParagraphElement>(null);
  const id = useId();

  // Measured while clamped: whether the text is longer than the lines shown.
  // Again when the width changes, such as when a phone is turned.
  useLayoutEffect(() => {
    const element = text.current;
    if (!element || expanded) return;
    const measure = () =>
      setOverflows(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [children, expanded]);

  return (
    <>
      <Paragraph
        ref={text}
        id={id}
        className={expanded ? styles.text : `${styles.text} ${styles.clamped}`}
      >
        {children}
      </Paragraph>
      {(overflows || expanded) && (
        <Button
          variant="tertiary"
          data-size="sm"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
          className={styles.toggle}
        >
          {expanded ? "Vis mindre" : "Les mer"}
        </Button>
      )}
    </>
  );
}
