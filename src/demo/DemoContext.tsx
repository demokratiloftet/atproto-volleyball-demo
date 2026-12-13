// Demo settings: which role to view the app as, which state to show (content,
// loading, error, empty), and whether to show example data. They let the design
// be reviewed before the toolkit components that provide the real data exist.
//
// Everything in `src/demo/` is temporary. Remove a piece when the real
// component replaces it: the role when atproto-roles-client is in place, the
// example data when each tab gets real data.

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Loadable } from "../ui/loadable.ts";
import { isRoleId, type RoleId } from "./roles.ts";

/**
 * Placeholders, example data and the demo settings are shown in development,
 * or in a build made with `VITE_SHOW_PLACEHOLDERS=true` (for example for a
 * design review). A normal production build has none of them.
 */
export const SHOW_PLACEHOLDERS =
  import.meta.env.DEV || import.meta.env.VITE_SHOW_PLACEHOLDERS === "true";

export type View = "content" | "loading" | "error" | "empty";

type Settings = { role: RoleId; view: View; exampleData: boolean };

// What the app does without placeholders: no role, real data only.
const PRODUCTION: Settings = {
  role: "publikum",
  view: "content",
  exampleData: false,
};

const DEFAULTS: Settings = { ...PRODUCTION, exampleData: true };

const STORAGE_KEY = "demo-settings";

function loadSettings(): Settings {
  if (!SHOW_PLACEHOLDERS) return PRODUCTION;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "");
    if (typeof saved !== "object" || saved === null) return DEFAULTS;
    const { role, view, exampleData } = saved as Record<string, unknown>;
    return {
      role: isRoleId(role) ? role : DEFAULTS.role,
      view:
        view === "loading" || view === "error" || view === "empty"
          ? view
          : "content",
      exampleData:
        typeof exampleData === "boolean" ? exampleData : DEFAULTS.exampleData,
    };
  } catch {
    return DEFAULTS;
  }
}

type Demo = Settings & {
  update: (changes: Partial<Settings>) => void;
  /** Whether the current user has `role`. Stands in for atproto-roles-client. */
  hasRole: (role: string) => boolean;
  /** Whether a card or post with this `audience` is shown to the current user. */
  canSee: (audience?: readonly string[]) => boolean;
  /**
   * What a page should show: the state picked in the demo settings, or else
   * `example` if example data is on, or else the real data.
   */
  present: <T>(real: Loadable<T>, example: T, empty: T) => Loadable<T>;
  /**
   * Like `present`, for pages that only show real data: the state picked in
   * the demo settings, or else the real data. Example data does not apply.
   */
  override: <T>(real: Loadable<T>, empty: T) => Loadable<T>;
};

const DemoContext = createContext<Demo | undefined>(undefined);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(loadSettings);

  useEffect(() => {
    if (SHOW_PLACEHOLDERS) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
  }, [settings]);

  const hasRole = (role: string) =>
    settings.role !== "publikum" && settings.role === role;

  const demo: Demo = {
    ...settings,
    update: (changes) => setSettings((old) => ({ ...old, ...changes })),
    hasRole,
    // Same rule as atproto-info's filterByAudience: no audience means everyone.
    canSee: (audience) =>
      audience === undefined || audience.length === 0 || audience.some(hasRole),
    present: (real, example, empty) =>
      demo.override(
        settings.exampleData ? { status: "ready", data: example } : real,
        empty,
      ),
    override: (real, empty) => {
      if (settings.view === "loading") return { status: "loading" };
      if (settings.view === "error") return { status: "error" };
      if (settings.view === "empty") return { status: "ready", data: empty };
      return real;
    },
  };

  return <DemoContext.Provider value={demo}>{children}</DemoContext.Provider>;
}

export function useDemo(): Demo {
  const demo = useContext(DemoContext);
  if (demo === undefined) throw new Error("useDemo needs a DemoProvider");
  return demo;
}
