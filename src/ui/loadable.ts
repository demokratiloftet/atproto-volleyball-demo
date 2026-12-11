/** Data that is being fetched: still loading, failed, or ready to show. */
export type Loadable<T> =
  { status: "loading" } | { status: "error" } | { status: "ready"; data: T };
