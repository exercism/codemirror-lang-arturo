# Arturo language support for CodeMirror

This repo contains the grammar for the [Arturo language](https://arturo-lang.io/).

## Autocomplete

`arturo()` includes autocomplete. It offers:

- Arturo's builtin functions, with their arguments, and snippets for common constructs such as `function`, `loop` and `define`.
- The labels, parameters and loop variables in scope at the cursor.
- The attributes of a builtin after a `.`, as in `split.lines`.
- The types after a `:`, including types defined with `define`.
- The fields and methods of a type after `this\`, and the keys of a dictionary after `name\`.

The list of builtins in `src/builtins.ts` comes from Arturo's own source. To update it, clone https://github.com/arturo-lang/arturo and run `bun scripts/generate-builtins.ts <path to the clone>`.
