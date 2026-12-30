import {
  Button,
  Dialog,
  Heading,
  Paragraph,
} from "@digdir/designsystemet-react";
import { useId } from "react";
import styles from "./Page.module.css";

/**
 * Asks before text that has been written is thrown away, when a form with a
 * draft is cancelled. Keeping on writing is the safe choice, so it is the one
 * Escape and a tap outside give.
 */
export function DiscardDialog({
  open,
  onDiscard,
  onKeep,
}: {
  open: boolean;
  onDiscard: () => void;
  onKeep: () => void;
}) {
  const headingId = useId();
  return (
    <Dialog
      open={open}
      onClose={onKeep}
      closedby="any"
      aria-labelledby={headingId}
    >
      <Heading id={headingId} level={2} data-size="xs">
        Forkaste utkastet?
      </Heading>
      <Paragraph>Teksten du har skrevet blir borte.</Paragraph>
      <div className={styles.dialogActions}>
        <Button data-color="danger" onClick={onDiscard}>
          Forkast
        </Button>
        <Button variant="secondary" onClick={onKeep}>
          Fortsett å skrive
        </Button>
      </div>
    </Dialog>
  );
}
