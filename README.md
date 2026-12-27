# Arturo language support for CodeMirror

This repo contains the grammar for the [Arturo language](https://arturo-lang.io/).

## Autocomplete

`arturo()` includes autocomplete. It offers:

- Arturo's builtin functions, with their arguments, and snippets for common constructs such as `function`, `loop` and `define`.
- The labels, parameters and loop variables in scope at the cursor.
- The attributes of a builtin after a `.`, as in `split.lines`.
- The types after a `:`, including types defined with `define`.
- The fields and methods of a type after `this\`, and the keys of a dictionary after `name\`.

The completion panel and editor hovers show short descriptions for builtin functions, constants, attributes and types. They also show the argument and return types of functions and the value types of attributes.

## Playground

Run `bun install` and `bun dev`, then open the local URL printed by Vite. Hover over `split`, `.lines`, `pi`, or `:logical` in the sample, or type `split.li` or `:log` to try completion details.

## Builtins and constants

The editor highlights Arturo's builtin functions as keywords and its constants (such as `any`, `pi` and `_`) as atoms.
Autocomplete offers them too.
The list of builtins and constants in `src/builtins.ts` comes from the source of Arturo 0.11.0.
To update it, clone https://github.com/arturo-lang/arturo at the release's tag and run `bun scripts/generate-builtins.ts <path to the clone>`.
