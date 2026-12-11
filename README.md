# Sun Devil mode

A Claude Code mod in ASU maroon and gold. It gives the session:

- a dark maroon-and-gold theme with hard-cornered message cards
- a **Today** side panel (`/today`) with a short checklist
- **Pick up where you left off** (`/recent`): your earlier sessions as cards, with a button to copy the resume command
- **ISSC Connect answers as table cards**: when the ISSC Connect MCP server answers (travel checks, work eligibility, enrollment, "is this allowed?"), each answer is drawn as a stack of cards with one table per section: checks, documents to carry, next steps, other urgent items, and the facts used from the student's record. Other tools look the same as before.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install sun-devil --marketplace kgervin/sun-devil-ui-mod
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```bash
claude plugin install sun-devil --marketplace kgervin/sun-devil-ui-mod
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `kgervin/sun-devil-ui-mod`, then Add plugin.

## Develop

```bash
claude plugin validate .
```

```bash
claude plugin test .
```
