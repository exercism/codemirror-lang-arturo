import { describe, expect, test } from "bun:test";
import { classHighlighter, highlightTree } from "@lezer/highlight";
import { arturoLanguage } from "../src/index";

// The highlight class of each word in the source, as `word:class`.
function classes(source: string) {
  let tree = arturoLanguage.parser.parse(source);
  let found: string[] = [];
  highlightTree(tree, classHighlighter, (from, to, cls) => {
    let text = source.slice(from, to);
    if (/^[\w?]+$/.test(text)) found.push(`${text}:${cls}`);
  });
  return found;
}

describe("highlighting", () => {
  test("builtins are keywords", () => {
    expect(classes("when [x -> print x]")).toEqual([
      "when:tok-keyword",
      "x:tok-variableName",
      "print:tok-keyword",
      "x:tok-variableName",
    ]);
  });

  test("predicates and feature builtins are keywords", () => {
    expect(classes("even? 2\nencrypt s k")).toEqual([
      "even?:tok-keyword",
      "2:tok-number",
      "encrypt:tok-keyword",
      "s:tok-variableName",
      "k:tok-variableName",
    ]);
  });

  test("constants are atoms", () => {
    expect(classes("any _ pi tau typeError")).toEqual([
      "any:tok-atom",
      "_:tok-atom",
      "pi:tok-atom",
      "tau:tok-atom",
      "typeError:tok-atom",
    ]);
  });

  test("builtin names that name something else keep that highlighting", () => {
    expect(classes("f: function [size][this\\size]\nloop xs 'max []")).toEqual([
      "function:tok-keyword",
      "size:tok-variableName tok-definition",
      "size:tok-variableName",
      "loop:tok-keyword",
      "xs:tok-variableName",
      "max:tok-variableName",
    ]);
  });
});
