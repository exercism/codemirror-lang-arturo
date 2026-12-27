import {
  Completion,
  CompletionContext,
  CompletionResult,
  completeFromList,
  ifNotIn,
  snippetCompletion as snip,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { EditorState, Text } from "@codemirror/state";
import { EditorView, hoverTooltip } from "@codemirror/view";
import { SyntaxNode } from "@lezer/common";
import { type Builtin, builtins, constants, modules, typeLists } from "./builtins";

const dontComplete = [
  "String",
  "Regex",
  "LineComment",
  "Char",
  "Color",
  "Unit",
  "Integer",
  "Floating",
  "Version",
];

const containers = ["Program", "Block", "Inline", "Dictionary", "Function"];

const identifier = /^[A-Za-z_][\w?]*$/;
const word = /[A-Za-z_][\w?]*$/;

/// Snippets for Arturo's common constructs.
export const snippets: readonly Completion[] = [
  snip("${name}: function [${params}][\n\t${}\n]", {
    label: "function",
    detail: "definition",
    type: "keyword",
  }),
  snip("$[${params}][\n\t${}\n]", {
    label: "$",
    detail: "function",
    type: "keyword",
  }),
  snip("if ${condition} [\n\t${}\n]", {
    label: "if",
    detail: "block",
    type: "keyword",
  }),
  snip("switch ${condition}\n\t-> ${then}\n\t-> ${else}", {
    label: "switch",
    detail: "/ else",
    type: "keyword",
  }),
  snip("unless ${condition} [\n\t${}\n]", {
    label: "unless",
    detail: "block",
    type: "keyword",
  }),
  snip("case ${value} [\n\t${match} -> ${}\n\tany -> ${}\n]", {
    label: "case",
    detail: "block",
    type: "keyword",
  }),
  snip("when [\n\t${condition} -> ${}\n\tany -> ${}\n]", {
    label: "when",
    detail: "block",
    type: "keyword",
  }),
  snip("loop ${collection} '${item} [\n\t${}\n]", {
    label: "loop",
    detail: "block",
    type: "keyword",
  }),
  snip("while [${condition}] [\n\t${}\n]", {
    label: "while",
    detail: "loop",
    type: "keyword",
  }),
  snip("map ${collection} '${item} -> ${}", {
    label: "map",
    detail: "/ arrow",
    type: "keyword",
  }),
  snip("select ${collection} '${item} -> ${}", {
    label: "select",
    detail: "/ arrow",
    type: "keyword",
  }),
  snip("fold ${collection} [${acc} ${item}] -> ${}", {
    label: "fold",
    detail: "/ arrow",
    type: "keyword",
  }),
  snip("define :${name} [\n\tinit: constructor [${fields}]\n\t${}\n]", {
    label: "define",
    detail: "type",
    type: "keyword",
  }),
  snip("${name}: method [${params}][\n\t${}\n]", {
    label: "method",
    detail: "definition",
    type: "keyword",
  }),
];

const keywords: readonly Completion[] = [
  { label: "this", type: "keyword" },
  ...constants.map<Completion>(([label, moduleId, summary]) => ({
    label,
    type: "keyword",
    info: () => builtinInfo(document, label, modules[moduleId], summary),
  })),
];

const builtinOptions: readonly Completion[] = builtins.map((builtin) => {
  const [label, , args] = builtin;
  return {
    label,
    type: "function",
    detail: args,
    info: () => builtinInfo(document, ...functionHelp(builtin)),
  };
});

function functionHelp(
  [name, moduleId, args, , argumentTypes, returnType, summary]: Builtin
): [string, string, string] {
  const names = args.split(" ");
  const parameters = argumentTypes.map((typeId, i) => `${names[i]}: ${typeLists[typeId]}`);
  const returns = returnType === 0 ? "" : ` → ${typeLists[returnType]}`;
  return [`${name} [${parameters.join(", ")}]${returns}`, modules[moduleId], summary];
}

function builtinInfo(doc: Document, signature: string, module: string, summary: string) {
  const dom = doc.createElement("div");
  dom.className = "cm-arturo-builtin-info";
  const heading = dom.appendChild(doc.createElement("code"));
  heading.textContent = signature;
  if (summary) dom.appendChild(doc.createElement("div")).textContent = summary;
  dom.appendChild(doc.createElement("small")).textContent = module;
  return dom;
}

const builtinsByName = new Map(builtins.map((builtin) => [builtin[0], builtin]));
const constantsByName = new Map(constants.map((constant) => [constant[0], constant]));

function helpAt(state: EditorState, node: SyntaxNode): [string, string, string] | null {
  if (node.name === "Type") {
    const label = text(state.doc, node);
    const summary = builtinTypes.get(label.slice(1));
    return summary ? [label, "Builtin type", summary] : null;
  }

  if (node.name === "Attribute" || node.name === "AttributeLabel") {
    const owner = attributeOwner(state, node.from);
    if (!owner) return null;
    const [builtin, moduleId, , attrs] = owner;
    const name = text(state.doc, node).slice(1);
    const attr = attrs.find(([label]) => label === name);
    return attr ? [`${builtin}.${attr[0]} ${typeLists[attr[1]]}`, modules[moduleId], attr[2]] : null;
  }

  const isFunction = node.name === "Builtin" || node.name === "function" || node.name === "method";
  const isConstant = node.name === "Constant" || node.name === "Logical" || node.name === "null";
  if (!isFunction && !isConstant) return null;
  const context = node.parent?.parent?.name;
  if (context === "Literal" || context === "Path" || context === "Parameter") return null;
  const name = text(state.doc, node);
  if (localNames(state, node.from + 1).some((local) => local.label === name)) return null;

  if (isFunction) {
    const builtin = builtinsByName.get(name);
    return builtin ? functionHelp(builtin) : null;
  }
  const constant = constantsByName.get(name === "_" ? "any" : name);
  return constant ? [name, modules[constant[1]], constant[2]] : null;
}

export const builtinHelp = [
  hoverTooltip((view, pos, side) => {
    const node = syntaxTree(view.state).resolveInner(pos, side);
    const help = helpAt(view.state, node);
    if (!help) return null;
    return {
      pos: node.from,
      end: node.to,
      above: true,
      create: () => ({ dom: builtinInfo(view.dom.ownerDocument, ...help) }),
    };
  }, { hideOnChange: true }),
  EditorView.baseTheme({
    ".cm-arturo-builtin-info": {
      maxWidth: "min(32rem, 65vw)",
      padding: "0.5em 0.75em",
      overflowWrap: "anywhere",
    },
    ".cm-arturo-builtin-info code": { whiteSpace: "normal" },
    ".cm-arturo-builtin-info div": { marginTop: "0.35em" },
  }),
];

// Arturo 0.11.0 ValueKind names, with short descriptions for the editor.
const builtinTypes = new Map([
  ["null", "The type of null, Arturo's empty value."],
  ["logical", "A truth value that can be true, false, or maybe."],
  ["integer", "A whole number, such as -3 or 42."],
  ["floating", "A floating-point number, such as 3.5 or 2e3."],
  ["complex", "A number with real and imaginary parts."],
  ["rational", "An exact fraction with an integer numerator and denominator."],
  ["version", "A version number, such as 1.2.3."],
  ["type", "A value representing a builtin or user-defined type."],
  ["char", "A single character, such as 'a'."],
  ["string", "A sequence of Unicode characters."],
  ["word", "An identifier, such as count."],
  ["literal", "A quoted identifier, such as 'count."],
  ["label", "An identifier ending in a colon, used to assign a value."],
  ["attribute", "A flag on a call, such as .lines in split.lines."],
  ["attributeLabel", "A named call option that takes a value after its colon."],
  ["path", "An access path, such as person\\name."],
  ["pathLabel", "A path ending in a colon, used for assignment."],
  ["pathLiteral", "A quoted path, such as 'person\\name."],
  ["symbol", "A punctuation token, such as + or ->."],
  ["symbolLiteral", "A quoted symbol, such as '++."],
  ["unit", "A unit of measurement, such as meters or seconds."],
  ["quantity", "A numeric value with a unit of measurement."],
  ["error", "An error value with a message and an error kind."],
  ["errorKind", "A category of error."],
  ["regex", "A regular expression for matching text."],
  ["color", "A color, such as #red or #0077BB."],
  ["date", "A date and time value."],
  ["binary", "A sequence of bytes."],
  ["dictionary", "An ordered collection of key-value pairs."],
  ["object", "An instance of a user-defined type."],
  ["store", "A persistent collection of key-value pairs."],
  ["function", "A callable value with parameters and a body."],
  ["method", "A callable value that operates on an object."],
  ["inline", "An inline block of expressions enclosed in parentheses."],
  ["block", "A group of values or expressions enclosed in square brackets."],
  ["module", "A value that groups definitions under a shared scope."],
  ["range", "A sequence defined by bounds and a step."],
  ["database", "A connection to a database."],
  ["socket", "A network socket."],
  ["bytecode", "Compiled Arturo instructions."],
  ["task", "A unit of concurrent work."],
  ["event", "A named event that can notify handlers."],
  ["channel", "Passes values between concurrent tasks."],
  ["pointer", "A native memory address used when calling foreign code."],
  ["nothing", "Indicates that a builtin returns no value."],
  ["any", "Accepts a value of any type."],
]);

const builtinTypeOptions = [...builtinTypes].map<Completion>(([name, summary]) => ({
  label: `:${name}`,
  type: "type",
  info: () => builtinInfo(document, `:${name}`, "Builtin type", summary),
}));

function text(doc: Text, node: SyntaxNode) {
  return doc.sliceString(node.from, node.to);
}

function labelName(doc: Text, node: SyntaxNode) {
  return text(doc, node).slice(0, -1);
}

function isDefine(doc: Text, block: SyntaxNode) {
  let type = block.prevSibling;
  let define = type?.prevSibling;
  return type?.name == "Type" && define && text(doc, define) == "define";
}

function wordsIn(doc: Text, block: SyntaxNode, names: Map<string, Completion>) {
  for (let ch = block.firstChild; ch; ch = ch.nextSibling) {
    if (ch.name == "Word" || ch.name == "Parameter") {
      let name = text(doc, ch);
      if (!names.has(name)) names.set(name, { label: name, type: "variable" });
    }
  }
}

function onlyWords(block: SyntaxNode) {
  for (let ch = block.firstChild; ch; ch = ch.nextSibling) {
    if (!["Word", "Type", "[", "]"].includes(ch.name)) return false;
  }
  return true;
}

// Labels anywhere in a function body or at the top level, apart from those
// in nested functions, dictionaries and type definitions. Arturo blocks
// don't make a new scope, so a label set inside a loop is still visible
// after it.
function labelsIn(doc: Text, node: SyntaxNode, names: Map<string, Completion>) {
  for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
    if (ch.name == "Label") {
      let name = labelName(doc, ch);
      if (names.has(name)) continue;
      let isFunction = ch.nextSibling?.name == "Function";
      names.set(name, { label: name, type: isFunction ? "function" : "variable" });
    } else if (ch.name == "Block" || ch.name == "Inline") {
      // `[a b]: values` sets several names at once.
      let next = ch.nextSibling;
      if (next?.name == "Symbol" && next.from == ch.to && text(doc, next) == ":")
        wordsIn(doc, ch, names);
      else if (!isDefine(doc, ch)) labelsIn(doc, ch, names);
    }
  }
}

// The names declared for a loop or iterator body: `loop xs 'x [...]`,
// `map xs [a b] [...]` or `map xs 'x -> ...`.
function iteratorNames(doc: Text, body: SyntaxNode, names: Map<string, Completion>) {
  let params = body.prevSibling;
  if (params?.name == "Symbol" && text(doc, params) == "->") params = params.prevSibling;
  if (params?.name == "Literal" && params.lastChild?.name == "Word")
    wordsIn(doc, params, names);
  else if (params?.name == "Block" && onlyWords(params)) wordsIn(doc, params, names);
}

function localNames(state: EditorState, pos: number): Completion[] {
  let doc = state.doc;
  let names = new Map<string, Completion>();
  let inner: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1);

  for (let node: SyntaxNode | null = inner; node; node = node.parent) {
    if (node.name == "Block" || node.name == "Inline") iteratorNames(doc, node, names);
    if (node.name == "Function") {
      let params = node.getChild("Parameters");
      if (params && pos > params.to) {
        for (let p of params.getChildren("Parameter")) wordsIn(doc, p, names);
        let body = node.lastChild;
        if (body?.name == "Block") labelsIn(doc, body, names);
      }
    }
    if (node.name == "Program") labelsIn(doc, node, names);
  }

  // An arrow body on the line being typed: `loop xs 'x -> |`.
  let parent = inner?.parent;
  for (let ch = parent?.firstChild; ch && ch.from < pos; ch = ch.nextSibling) {
    if (ch.name == "Symbol" && text(doc, ch) == "->" && doc.lineAt(ch.from).number == doc.lineAt(pos).number)
      iteratorNames(doc, ch.nextSibling ?? ch, names);
  }

  return [...names.values()];
}

function definedTypes(state: EditorState): Completion[] {
  let doc = state.doc;
  let found: Completion[] = [];
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name != "Type") return;
      let define = node.node.prevSibling;
      if (define && text(doc, define) == "define") {
        found.push({ label: text(doc, node.node), type: "type" });
      }
    },
  });
  return found;
}

function typeCompletion(context: CompletionContext): CompletionResult | null {
  let before = context.matchBefore(/(^|[\s(\[]):[A-Za-z_]*\w*$/);
  if (!before) return null;
  let from = before.text.startsWith(":") ? before.from : before.from + 1;
  let options = builtinTypeOptions.concat(definedTypes(context.state));
  return { from, options, validFor: /^:[A-Za-z_]*\w*$/ };
}

// Attributes of the function call before the cursor: `split.|` or
// `sort .descending .|`.
function attributeCompletion(context: CompletionContext): CompletionResult | null {
  const before = context.matchBefore(/\.[A-Za-z_]*\w*$/);
  if (!before) return null;
  const owner = attributeOwner(context.state, before.from);
  if (!owner) return null;
  const [name, moduleId, , attrs] = owner;
  if (!attrs.length) return null;

  const options = attrs.map(([attr, typeId, summary]) => ({
    label: "." + attr,
    type: "property",
    info: () => builtinInfo(document, `${name}.${attr} ${typeLists[typeId]}`, modules[moduleId], summary),
  }));
  return { from: before.from, options, validFor: /^\.[\w?]*:?$/ };
}

function attributeOwner(state: EditorState, from: number) {
  let prev: SyntaxNode | null = syntaxTree(state).resolveInner(from, -1);
  if (containers.includes(prev.name)) prev = prev.childBefore(from);
  else while (prev.parent && !containers.includes(prev.parent.name)) prev = prev.parent;
  for (let steps = 0; prev && steps < 6; steps++, prev = prev.prevSibling) {
    const head = prev.firstChild;
    if (prev.name === "Word" || (prev.name === "Function" && head?.to === prev.to)) {
      const name = text(state.doc, prev);
      const builtin = builtinsByName.get(name);
      if (builtin && !localNames(state, prev.from + 1).some((local) => local.label === name)) return builtin;
      return undefined;
    }
  }
}

// The fields of a type defined in the file, for `this\|` or `\|`, and the
// keys of a dictionary set by a label, for `name\|`.
function pathCompletion(context: CompletionContext): CompletionResult | null {
  let before = context.matchBefore(/(?:[A-Za-z_][\w?]*)?\\[\w?]*$/);
  if (!before) return null;
  let doc = context.state.doc;
  let slash = before.text.lastIndexOf("\\");
  let head = before.text.slice(0, slash);
  let from = before.from + slash + 1;
  let names = new Map<string, Completion>();
  let tree = syntaxTree(context.state);

  if (head == "" || head == "this") {
    for (let node: SyntaxNode | null = tree.resolveInner(context.pos, -1); node; node = node.parent) {
      if (node.name == "Block" && isDefine(doc, node)) {
        fieldsOf(doc, node, names);
        break;
      }
    }
  } else {
    tree.iterate({
      enter(ref) {
        if (ref.name != "Label" || labelName(doc, ref.node) != head) return;
        let value = ref.node.nextSibling;
        if (value?.name == "Dictionary") fieldsOf(doc, value, names);
      },
    });
  }

  if (!names.size) return null;
  return { from, options: [...names.values()], validFor: /^[\w?]*$/ };
}

function fieldsOf(doc: Text, block: SyntaxNode, names: Map<string, Completion>) {
  for (let ch = block.firstChild; ch; ch = ch.nextSibling) {
    if (ch.name != "Label") continue;
    let name = labelName(doc, ch);
    let value = ch.nextSibling;
    if (value && text(doc, value) == "constructor") {
      // `init: constructor [x :integer y]` sets the fields x and y.
      if (value.nextSibling?.name == "Block") wordsIn(doc, value.nextSibling, names);
      continue;
    }
    let isMethod = value?.name == "Function";
    names.set(name, { label: name, type: isMethod ? "method" : "property" });
  }
}

/// Completes the names declared in the file that are in scope at the
/// cursor, the attributes of the function before a `.`, the members
/// after a `\` and the types after a `:`.
export function localCompletionSource(context: CompletionContext): CompletionResult | null {
  let inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (dontComplete.includes(inner.name)) return null;

  let special = typeCompletion(context) || attributeCompletion(context) || pathCompletion(context);
  if (special) return special;

  let before = context.matchBefore(word);
  if (!before && !context.explicit) return null;
  if (before && !identifier.test(before.text)) return null;
  if (context.matchBefore(/[\\.:][\w?]*$/)) return null;

  return {
    options: localNames(context.state, context.pos),
    from: before ? before.from : context.pos,
    validFor: /^[\w?]*$/,
  };
}

// Builtins, keywords and snippets after a word character, so that they don't
// pop up after `\`, `.` or `:`.
const globalSource = completeFromList([...snippets, ...keywords, ...builtinOptions]);

export function globalCompletionSource(context: CompletionContext) {
  let before = context.matchBefore(/(^|[^\w?\\.:'])[A-Za-z_][\w?]*$/);
  if (!before && !context.explicit) return null;
  if (context.matchBefore(/[\\.:'][\w?]*$/)) return null;
  return globalSource(context);
}

export const arturoCompletion = ifNotIn(dontComplete, globalCompletionSource);
