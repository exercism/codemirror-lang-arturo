import { Builtin, Constant } from "./lezer/parser.terms";
import { builtins, constants } from "./builtins";

// The grammar reads `function`, `method`, the logicals and `null` itself.
const ownWords = ["function", "method", "true", "false", "maybe", "null"];

const builtinNames = new Set(
  builtins.map(([name]) => name).filter((name) => !name.startsWith("__") && !ownWords.includes(name))
);

// `_` is the alias of `any`.
const constantNames = new Set(["_", ...constants.map(([name]) => name).filter((name) => !ownWords.includes(name))]);

export function specializeIdentifier(name: string) {
  if (constantNames.has(name)) return Constant;
  if (builtinNames.has(name)) return Builtin;
  return -1;
}
