// The little of SPDX expressions that the packages use: names, AND, OR, WITH and brackets ("/" is the old way to write OR).

/** Which licences to use something under: the first accepted way in the order of `accepted`, or null if there is none. */
export function choose(expression, accepted) {
  const words = (expression ?? "").replace(/\//g, " OR ").replace(/([()])/g, " $1 ").split(/\s+/).filter(Boolean);
  let i = 0;
  const rank = (ids) => Math.max(...ids.map((id) => accepted.indexOf(id)));
  const or = () => {
    let best = and();
    while (words[i] === "OR") {
      i++;
      const next = and();
      if (next && (!best || rank(next) < rank(best))) best = next;
    }
    return best;
  };
  const and = () => {
    let all = one();
    while (words[i] === "AND") {
      i++;
      const next = one();
      all = all && next && [...new Set([...all, ...next])];
    }
    return all;
  };
  const one = () => {
    if (words[i] === "(") {
      i++;
      const inside = or();
      if (words[i++] !== ")") throw new Error(`Not a licence expression: ${expression}`);
      return inside;
    }
    let id = words[i++];
    if (!id || ["AND", "OR", "WITH", ")"].includes(id)) return null;
    if (words[i] === "WITH") {
      id += ` WITH ${words[i + 1]}`;
      i += 2;
    }
    return accepted.includes(id) ? [id] : null;
  };
  const result = or();
  return i === words.length ? result : null;
}

/** Is the file one of `places`, or inside one of those that end with "/"? */
export const covered = (file, places) => places.some((p) => (p.endsWith("/") ? file.startsWith(p) : file === p));
