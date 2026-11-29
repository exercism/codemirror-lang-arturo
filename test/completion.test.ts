import { describe, expect, test } from "bun:test";
import { CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { arturo } from "../src/index";
import { arturoCompletion, localCompletionSource } from "../src/complete";

// `|` marks the cursor.
function state(source: string) {
  let pos = source.indexOf("|");
  let doc = source.slice(0, pos) + source.slice(pos + 1);
  let s = EditorState.create({ doc, extensions: [arturo()] });
  // The parse can stop early under load, so finish it before reading the tree.
  ensureSyntaxTree(s, doc.length, 5000);
  return { state: s.update({}).state, pos };
}

function labels(result: CompletionResult | null | Promise<CompletionResult | null>) {
  return (result as CompletionResult | null)?.options.map((o) => o.label) ?? [];
}

function local(source: string, explicit = false) {
  let { state: s, pos } = state(source);
  return labels(localCompletionSource(new CompletionContext(s, pos, explicit)));
}

function global(source: string) {
  let { state: s, pos } = state(source);
  return labels(arturoCompletion(new CompletionContext(s, pos, false)));
}

describe("global completion", () => {
  test("offers builtins, keywords and snippets", () => {
    let options = global("pri|");
    expect(options).toContain("print");
    expect(options).toContain("true");
    expect(options).toContain("function");
  });

  test("offers nothing in strings or comments", () => {
    expect(global('"pri|"')).toEqual([]);
    expect(global("; pri|")).toEqual([]);
  });

  test("offers nothing after a path or attribute", () => {
    expect(global("x\\pri|")).toEqual([]);
    expect(global("split.li|")).toEqual([]);
  });
});

describe("local completion", () => {
  test("offers labels at the top level", () => {
    let source = 'greeting: "hello"\nshout: function [x][upper x]\npri|';
    expect(local(source)).toContain("greeting");
    expect(local(source)).toContain("shout");
  });

  test("offers parameters and labels inside a function", () => {
    let source = "twoFer: function [name :string][\n  result: 1\n  n|\n]";
    let options = local(source);
    expect(options).toContain("name");
    expect(options).toContain("result");
    expect(options).toContain("twoFer");
  });

  test("keeps parameters and labels inside their function", () => {
    let source = "f: function [secret][\n  hidden: 1\n]\ns|";
    let options = local(source);
    expect(options).toContain("f");
    expect(options).not.toContain("secret");
    expect(options).not.toContain("hidden");
  });

  test("offers labels set inside a nested block", () => {
    let source = "f: function [x][\n  if x [found: true]\n  fo|\n]";
    expect(local(source)).toContain("found");
  });

  test("offers loop variables in the loop body", () => {
    expect(local("loop xs 'item [\n  it|\n]")).toContain("item");
    expect(local("loop xs [key value][\n  ke|\n]")).toContain("value");
    expect(local("map xs 'die -> d|")).toContain("die");
  });

  test("offers names set by a multiple assignment", () => {
    expect(local("[home away]: split line\nho|")).toContain("away");
  });

  test("leaves out dictionary keys", () => {
    expect(local('d: #[name: "x"]\nn|')).not.toContain("name");
  });

  test("offers nothing in strings", () => {
    expect(local('x: 1\n"x|"')).toEqual([]);
  });
});

describe("attribute completion", () => {
  test("offers the attributes of the builtin before the dot", () => {
    let options = local("split.|");
    expect(options).toContain(".lines");
    expect(options).toContain(".by:");
  });

  test("looks past other attributes", () => {
    expect(local("sort .descending .|")).toContain(".by:");
  });
});

describe("type completion", () => {
  test("offers types after a colon", () => {
    expect(local("f: function [x :int|]")).toContain(":integer");
  });

  test("offers types defined in the file", () => {
    expect(local("define :robot [x: 1]\nto :r|")).toContain(":robot");
  });
});

describe("path completion", () => {
  let robot = `define :robot [
    init: constructor [x :integer direction :string]
    turns: #[ right: 1 left: 2 ]
    advance: method [][
        this\\|
    ]
]`;

  test("offers fields and methods after this", () => {
    let options = local(robot);
    expect(options).toContain("x");
    expect(options).toContain("direction");
    expect(options).toContain("turns");
    expect(options).toContain("advance");
    expect(options).not.toContain("init");
  });

  test("offers the keys of a dictionary", () => {
    let options = local('person: #[name: "Ann" age: 3]\nperson\\|');
    expect(options).toEqual(["name", "age"]);
  });
});
