import { compile, FAR, NEAR } from "./compile.js";
import type { Problem, Rule } from "./problem.js";
import type { Result } from "./solve.js";

export interface Check {
  /** How many of the things the rule asks for happened, out of how many it asks for. */
  met: number;
  total: number;
  /** People behind what was missed. */
  missed: string[];
}

/** Whether a finished plan does what one rule asks. A negative weight asks for the opposite. */
export function check(problem: Problem, result: Pick<Result, "assignment" | "seats">, rule: Rule): Check {
  // Compiling the rule by itself picks out exactly the people and tables the engine would.
  const only = { ...problem, rules: [rule], fixed: {} };
  const model = compile(only);
  const people = problem.people.map((p) => p.id);
  const tables = problem.tables.map((t) => t.id);
  const at = people.map((id) => tables.indexOf(result.assignment[id]!));
  const out: Check = { met: 0, total: 0, missed: [] };
  const missed = new Set<string>();
  const count = (ok: boolean, ...who: number[]) => {
    out.total++;
    if (ok) out.met++;
    else for (const i of who) missed.add(people[i]!);
  };
  const beside = (i: number, j: number) => {
    const seats = result.seats[tables[at[i]!]!]!;
    const gap = Math.abs(seats.indexOf(people[i]!) - seats.indexOf(people[j]!));
    return gap === 1 || gap === seats.length - 1;
  };
  const picked = (selector: Parameters<typeof select>[1]) => select(problem, selector);
  const eachPair = (a: boolean[], b: boolean[], each: (i: number, j: number) => void) => {
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) if ((a[i] && b[j]) || (a[j] && b[i])) each(i, j);
  };
  const seated = (i: number) => at[i]! >= 0;
  const dist = (a: number, b: number) => model.dist[a * model.t + b]!;
  const wants = !("weight" in rule) || (rule.weight !== "never" && !(typeof rule.weight === "number" && rule.weight < 0));

  switch (rule.type) {
    case "share":
    case "next": {
      const a = picked(rule.who);
      const b = rule.with ? picked(rule.with) : a;
      eachPair(a, b, (i, j) => {
        if (rule.type === "share") {
          const x = problem.people[i]!.attrs;
          const y = problem.people[j]!.attrs;
          if (rule.same && (x?.[rule.same] === undefined || x[rule.same] !== y?.[rule.same])) return;
          if (rule.differ && (x?.[rule.differ] === undefined || y?.[rule.differ] === undefined || x[rule.differ] === y[rule.differ])) return;
        }
        const together = seated(i) && at[i] === at[j];
        const happened = together && (rule.type === "share" || beside(i, j));
        // A refusal is kept while either of them has no seat.
        count(wants ? happened : !happened, i, j);
      });
      break;
    }
    case "seat": {
      const a = picked(rule.who);
      const b = select({ ...problem, people: problem.tables }, rule.at);
      const asked = rule.weight !== "never" && !(typeof rule.weight === "number" && rule.weight < 0);
      a.forEach((is, i) => is && count(seated(i) ? b[at[i]!] === asked : !asked, i));
      break;
    }
    case "distance": {
      const a = picked(rule.who);
      const targets = "tables" in rule.to ? select({ ...problem, people: problem.tables }, rule.to.tables) : null;
      const place = "place" in rule.to ? problem.places!.find((p) => p.id === (rule.to as { place: string }).place)! : null;
      // Near or far from no tables asks for nothing, as the engine has it.
      if (targets && !targets.includes(true)) break;
      const span = Math.max(0, ...problem.tables.flatMap((x) => problem.tables.map((y) => Math.hypot(x.x - y.x, x.y - y.y)))) || 1;
      const away = (j: number) => (place ? Math.hypot(problem.tables[j]!.x - place.x, problem.tables[j]!.y - place.y) / span : Math.min(1, ...tables.flatMap((_, k) => (targets![k] ? [dist(j, k)] : []))));
      a.forEach((is, i) => is && count(seated(i) && (rule.want === "near" ? away(at[i]!) <= NEAR : away(at[i]!) >= FAR) === wants, i));
      break;
    }
    case "gap": {
      const a = picked(rule.who);
      eachPair(a, rule.with ? picked(rule.with) : a, (i, j) => count(seated(i) && seated(j) && (rule.want === "near" ? dist(at[i]!, at[j]!) <= NEAR : at[i] !== at[j] && dist(at[i]!, at[j]!) >= FAR) === wants, i, j));
      break;
    }
    case "limit": {
      const a = picked(rule.who);
      const when = rule.when ? picked(rule.when) : a;
      tables.forEach((_, j) => {
        const here = people.map((_, i) => i).filter((i) => at[i] === j);
        if (!here.some((i) => when[i])) return;
        const mine = here.filter((i) => a[i]);
        count(mine.length <= (rule.max ?? Infinity) && mine.length >= (rule.min ?? 0), ...(mine.length ? mine : here));
      });
      break;
    }
    case "cluster":
    case "balance":
      break;
  }
  out.missed = [...missed];
  return out;
}

/** Which of the problem's people (or, given tables as people, tables) a selector picks. */
function select(problem: { people: Array<{ id: string; tags?: string[]; attrs?: Record<string, string> }> }, selector: import("./problem.js").Selector): boolean[] {
  return problem.people.map((p) => {
    const is = (s: import("./problem.js").Selector): boolean => {
      if (s === "all") return true;
      if ("ids" in s) return s.ids.includes(p.id);
      if ("tag" in s) return p.tags?.includes(s.tag) ?? false;
      if ("attr" in s) return p.attrs?.[s.attr] !== undefined && (!s.in || s.in.includes(p.attrs[s.attr]!));
      if ("not" in s) return !is(s.not);
      return "any" in s ? s.any.some(is) : s.every.every(is);
    };
    return is(selector);
  });
}
