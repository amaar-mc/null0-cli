# /code Mode - AI Code Orchestrator

## Overview

The `/code` command enters a **persistent code orchestration mode** where every prompt you type is automatically orchestrated through Claude Code with your full null0 context.

## How It Works

### Enter Code Mode

```bash
null0 chat
> /code
```

You'll see:
```
┌──────────────────────────────────────────┐
│        🔵 Code Mode - AI Orchestrator    │
│                                          │
│  Each prompt runs through Claude Code   │
│  Type /exit to return to normal chat    │
└──────────────────────────────────────────┘

Entering Code Mode - AI Orchestrator activated.

I'll run your prompts through Claude Code with full context.

Type your coding task, and I'll orchestrate the implementation.
Use /exit to return to normal chat.
```

### Visual Indicators

- **Blue theme** (ocean): Everything turns blue in code mode
- **🔵 Blue circle**: Shows mode is active
- **Progress updates**: See iteration count in real-time
- **Border color**: Blue border around the interface

### Give Coding Prompts

Every message you type is orchestrated:

```bash
> build a React todo app with add, delete, and complete functionality
```

You'll see:
```
🔵 [Claude Code - Iteration 1/5]

[Claude Code output streams here...]

✓ Code orchestration completed!
```

### Continue in Code Mode

Unlike the old `/code <prompt>` which was one-shot, this is **persistent**:

```bash
> add authentication to the todo app
🔵 [Claude Code - Iteration 1/5]
[Orchestrates with previous context...]

> add tests for the auth system
🔵 [Claude Code - Iteration 1/5]
[Continues orchestrating...]
```

### Exit Code Mode

```bash
> /exit
[Returns to normal chat mode with original theme]
```

## Features

### 1. Autonomous Orchestration

- **Context-aware**: Uses your null0 persona, preferences, skills
- **Iterative**: Up to 5 iterations per prompt
- **Completion detection**: Stops when task is complete
- **Error handling**: Clear error messages

### 2. Visual Feedback

```
🔵 [Claude Code - Iteration 3/5]

Creating React component...
Adding TypeScript types...
Writing tests...
```

You see exactly what's happening in real-time.

### 3. Background Execution

Claude Code runs in the background with your OAuth token:
- No manual CLI interaction needed
- Streaming output to your chat
- Progress updates every iteration

### 4. Full Context

Every prompt includes:
- Your persona from `~/.null0/persona.md`
- Your skills from `~/.null0/skills.md`
- Your preferences from `~/.null0/preferences.md`
- Project context if in a project

## Comparison with Regular Chat

| Feature | Normal Chat | /code Mode |
|---------|-------------|------------|
| Provider | Selected AI (Claude/Codex/Gemini) | Always orchestrated through appropriate CLI |
| Iterations | Single response | Up to 5 iterations |
| Context | Basic conversation | Full null0 profile + orchestration |
| Visual | Normal theme | Blue theme with progress |
| Exit | N/A | /exit command |

## Technical Details

### Orchestration Process

1. **User enters prompt** in code mode
2. **null0 optimizes** prompt with user context
3. **Spawns Claude Code** (or appropriate CLI) with OAuth token
4. **Monitors progress** - shows iteration count
5. **Checks completion** - looks for success indicators
6. **Iterates if needed** - continues until done or max iterations
7. **Shows final status** - ✓ complete or ⚠ needs review

### Environment

When in code mode, null0 sets:
```bash
CLAUDE_CODE_OAUTH_TOKEN="your-setup-token"
```

And calls:
```bash
claude -p "optimized prompt with context" --output-format text
```

### Max Iterations

Default: **5 iterations** per prompt
- Can be configured in the orchestrator
- Prevents infinite loops
- Shows progress: `[Iteration X/5]`

## Example Session

```bash
$ null0 chat

> /code
Entering Code Mode - AI Orchestrator activated.

> create a CLI tool that fetches weather data
🔵 [Claude Code - Iteration 1/5]

Creating project structure...
Adding dependencies (axios, commander)...
Writing main CLI logic...
Adding error handling...

✓ Code orchestration completed!

> add tests for the CLI
🔵 [Claude Code - Iteration 1/5]

Setting up vitest...
Writing unit tests for weather fetcher...
Adding integration tests...

✓ Code orchestration completed!

> /exit
[Exited code mode - returned to normal chat]

> what's the weather today?
[Back to normal AI chat without orchestration]
```

## Benefits

### For Users

- 🎯 **Stay in the flow**: No switching between chat and CLI
- 🔄 **Iterative development**: Keeps working until done
- 📊 **Clear feedback**: See exactly what's happening
- 🎨 **Visual distinction**: Blue theme makes it obvious

### For Development

- 🤖 **True orchestration**: null0 guides the AI with your context
- 🔗 **Persistent mode**: Build complex apps step by step
- 🛡️ **Safe iteration limits**: Won't run forever
- 📝 **Full logging**: See all iterations in chat history

## Troubleshooting

### Code mode not working?

1. Check you're logged in: `null0 logout claude && null0 init`
2. Verify setup-token: Run `claude setup-token` and paste fresh token
3. Check CLI installed: `which claude`

### Iterations not progressing?

- Look for errors in output
- Check if Claude Code CLI is responding
- Try simpler prompts first

### Want to stop mid-orchestration?

- Use `/exit` to leave code mode
- Previous work is saved in chat history

## Tips

1. **Be specific**: "Build a React app" vs "Create a React component with props X, Y, Z"
2. **Build incrementally**: Start simple, add features in separate prompts
3. **Use context**: null0 remembers your stack preferences
4. **Check output**: Review each iteration before continuing

## Related Commands

- `/clone` - Enter AI clone mode (responds as you)
- `/chat` - Return to normal chat
- `/help` - See all commands

---

**Status**: ✅ Implemented and tested
**Version**: 0.1.0
**Mode Type**: Persistent (like /clone)
**Theme**: Ocean (blue)
