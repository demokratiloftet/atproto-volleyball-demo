// "Spørsmål og svar": users ask questions, and the organiser publishes answers
// for everyone. A placeholder: which toolkit component provides questions and
// verified answers is not decided yet.

import { useDemo } from "../demo/DemoContext.tsx";
import { exampleQuestions } from "../demo/exampleData.ts";
import type { Loadable } from "../ui/loadable.ts";
import {
  AudienceTag,
  ComingSoon,
  Notice,
  PageHeader,
  Tag,
  TimeAgo,
} from "../ui/Page.tsx";
import styles from "./QuestionsPage.module.css";

export type Question = {
  uri: string;
  text: string;
  askedBy: string;
  askedAt: string;
  /** How many others have said they wonder the same. */
  alsoWondering: number;
  /** Roles the question is shown to. Missing or empty means everyone. */
  audience?: string[];
  answer?: { text: string; answeredBy: string; answeredAt: string };
};

const NO_DATA: Loadable<Question[]> = { status: "ready", data: [] };

export function QuestionsPage() {
  const demo = useDemo();
  const state = demo.present(NO_DATA, exampleQuestions, []);

  return (
    <section>
      <PageHeader
        title="Spørsmål og svar"
        intro="Still et spørsmål. Arrangøren kan publisere svaret til alle."
      />

      <form className={styles.ask} onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="question" className={styles.askLabel}>
          Ditt spørsmål
        </label>
        <div className={styles.askRow}>
          <input
            id="question"
            className={styles.askInput}
            placeholder="Hva lurer du på?"
            disabled
          />
          <button type="submit" className={styles.askButton} disabled>
            Send
          </button>
        </div>
        <ComingSoon>Å stille spørsmål krever innlogging.</ComingSoon>
      </form>

      {state.status === "loading" ? (
        <Notice>Laster…</Notice>
      ) : state.status === "error" ? (
        <Notice>Kunne ikke hente spørsmål. Prøv igjen senere.</Notice>
      ) : (
        <QuestionList
          questions={state.data.filter((q) => demo.canSee(q.audience))}
        />
      )}
    </section>
  );
}

function QuestionList({ questions }: { questions: Question[] }) {
  if (questions.length === 0) return <Notice>Ingen spørsmål ennå.</Notice>;

  // Newest question first, like the board. No ranking by popularity.
  const sorted = [...questions].sort((a, b) =>
    b.askedAt.localeCompare(a.askedAt),
  );

  return sorted.map((question) => (
    <article key={question.uri} className={styles.question}>
      <div className={styles.tags}>
        {question.answer !== undefined ? (
          <Tag tone="success">Besvart</Tag>
        ) : (
          <Tag tone="waiting">Venter på svar</Tag>
        )}
        <AudienceTag audience={question.audience} />
      </div>

      <h3 className={styles.text}>{question.text}</h3>
      <p className={styles.meta}>
        Spurt av {question.askedBy} · <TimeAgo iso={question.askedAt} />
        {question.alsoWondering > 0 &&
          ` · ${question.alsoWondering} andre lurer også`}
      </p>

      {question.answer !== undefined && (
        <div className={styles.answer}>
          <p className={styles.answerText}>{question.answer.text}</p>
          <p className={styles.meta}>
            Svar fra <strong>{question.answer.answeredBy}</strong> ·{" "}
            <TimeAgo iso={question.answer.answeredAt} />
          </p>
        </div>
      )}
    </article>
  ));
}
