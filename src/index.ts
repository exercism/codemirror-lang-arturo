import { parser } from "./lezer/parser";
import {
  LRLanguage,
  LanguageSupport,
  indentNodeProp,
  foldNodeProp,
  foldInside,
  delimitedIndent,
} from "@codemirror/language";
import { styleTags, tags as t } from "@lezer/highlight";
import { arturoCompletion, builtinHelp, localCompletionSource } from "./complete";

export { localCompletionSource, snippets } from "./complete";

export const arturoLanguage = LRLanguage.define({
  name: "arturo",
  parser: parser.configure({
    props: [
      indentNodeProp.add({
        Inline: delimitedIndent({ closing: ")", align: false }),
        "Block Dictionary Parameters": delimitedIndent({ closing: "]", align: false }),
      }),
      foldNodeProp.add({
        "Inline Block Dictionary": foldInside,
      }),
      styleTags({
        Word: t.variableName,
        Builtin: t.keyword,
        Constant: t.atom,
        "Literal/Word/Builtin Literal/Word/Constant Path/Word/Builtin Path/Word/Constant": t.variableName,
        Label: t.definition(t.variableName),
        "Parameter/Word Parameter/Word/Builtin Parameter/Word/Constant": t.definition(t.variableName),
        "Dictionary/Label Path/Label AttributeLabel Attribute": t.propertyName,
        "function method": t.definitionKeyword,
        Unit: t.unit,
        Logical: t.bool,
        String: t.string,
        LineComment: t.lineComment,
        null: t.null,
        Type: t.typeName,
        Char: t.character,
        "Integer Version": t.number,
        Floating: t.float,
        Color: t.atom,
        "( )": t.paren,
        "[ ] #[": t.squareBracket,
        "{ }": t.brace,
        Escape: t.escape,
        Regex: t.regexp,
        "Literal SymbolLiteral": t.atom,
        Function: t.function(t.definition(t.variableName)),
        Symbol: t.atom,
      }),
    ],
  }),
  languageData: {
    commentTokens: { line: ";" },
  },
});

export function arturo() {
  return new LanguageSupport(arturoLanguage, [
    arturoLanguage.data.of({ autocomplete: arturoCompletion }),
    arturoLanguage.data.of({ autocomplete: localCompletionSource }),
    builtinHelp,
  ]);
}
