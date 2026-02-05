# Contributing to null0

Thank you for your interest in contributing to null0! This document provides guidelines for contributing to the project.

## Code of Conduct

This project adheres to a Code of Conduct that all contributors are expected to follow. Please read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before contributing.

## How to Contribute

### Reporting Bugs

1. Check if the bug has already been reported in [Issues](https://github.com/null0-ai/null0-cli/issues)
2. If not, create a new issue with:
   - Clear title and description
   - Steps to reproduce
   - Expected vs actual behavior
   - System information (OS, Node version, null0 version)
   - Relevant logs or screenshots

### Suggesting Features

1. Check if the feature has been suggested in [Discussions](https://github.com/null0-ai/null0-cli/discussions)
2. Create a new discussion with:
   - Clear description of the feature
   - Use cases and benefits
   - Potential implementation approach

### Pull Requests

1. **Fork** the repository
2. **Create** a feature branch: `git checkout -b feature/amazing-feature`
3. **Make** your changes
4. **Test** your changes: `npm test`
5. **Build** to ensure no errors: `npm run build`
6. **Commit** with clear messages: `git commit -m "feat: add amazing feature"`
7. **Push** to your fork: `git push origin feature/amazing-feature`
8. **Submit** a pull request

## Development Setup

### Prerequisites

- Node.js 20+ (for ESM support)
- npm or yarn
- Git

### Installation

```bash
git clone https://github.com/null0-ai/null0-cli.git
cd null0-cli
npm install
npm run build
npm link  # Makes `null0` command available locally
```

### Development Workflow

```bash
# Watch mode for development
npm run dev

# Run tests
npm test

# Build
npm run build

# Test the CLI locally
null0 --version
null0 chat
```

## Code Style

### TypeScript Guidelines

- Use TypeScript strict mode
- Prefer `async/await` over callbacks
- Use early returns over nested conditionals
- Follow existing patterns in the codebase

### File Naming

- React components: `PascalCase.tsx`
- Utilities: `kebab-case.ts` or `camelCase.ts`
- Test files: `*.test.ts`

### Import Conventions

- Always use `.js` extension in imports (NodeNext module resolution)
- Group imports: built-ins, external, internal
- Use named imports when possible

Example:
```typescript
import { readFile } from 'fs/promises'
import { join } from 'path'
import Anthropic from '@anthropic-ai/sdk'
import { readConfig } from '../storage/files.js'
```

## Testing

### Running Tests

```bash
npm test                    # Run all tests
npm test memory            # Run specific tests
npm test -- --watch        # Watch mode
```

### Writing Tests

- Use Vitest for unit tests
- Place tests in `src/**/__tests__/*.test.ts`
- Mock external dependencies
- Test edge cases and error handling

Example:
```typescript
import { describe, it, expect, vi } from 'vitest'
import { addMemory } from '../memory.js'

describe('addMemory', () => {
  it('categorizes skills correctly', async () => {
    // Test implementation
  })
})
```

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` New features
- `fix:` Bug fixes
- `docs:` Documentation changes
- `test:` Test additions or changes
- `refactor:` Code refactoring
- `chore:` Build process or tooling changes

Examples:
```
feat: add tone analysis command
fix: resolve OAuth timeout issue
docs: update README with examples
```

## Project Structure

```
null0-cli/
├── src/
│   ├── auth/          # Authentication (OAuth, keychain)
│   ├── chat/          # Chat REPL and provider
│   ├── commands/      # CLI commands
│   ├── memory/        # Context management
│   ├── storage/       # File operations
│   ├── ui/            # Ink components
│   └── index.ts       # Entry point
├── docs/              # Documentation
├── tests/             # Integration tests
└── package.json
```

## Adding New Features

### Before Starting

1. Open an issue or discussion first
2. Get feedback on the approach
3. Ensure it aligns with project goals

### Implementation Checklist

- [ ] Feature implemented
- [ ] Tests added
- [ ] Documentation updated
- [ ] Examples added to README
- [ ] Build succeeds
- [ ] No new vulnerabilities (`npm audit`)
- [ ] Code follows style guidelines

### For New Commands

1. Add command to `src/commands/`
2. Register in `src/commands/index.ts`
3. Add to SLASH_COMMANDS array (if chat command)
4. Update help text
5. Add tests
6. Document in README

### For New Context Files

1. Add path function to `src/storage/paths.ts`
2. Create storage module in `src/storage/`
3. Add to context injection in `src/memory/inject.ts`
4. Update documentation

## Security

### Reporting Vulnerabilities

**Do not** open public issues for security vulnerabilities.

Instead, email security@null0.dev (or use GitHub Security Advisories).

### Security Guidelines

- Never commit credentials or API keys
- Always use system keychain for secrets
- Validate user input
- Use secure defaults
- Follow OWASP guidelines

## Documentation

### Updating Docs

- Update README.md for user-facing changes
- Update CLAUDE.md for development notes
- Add JSDoc comments for public APIs
- Keep CHANGELOG.md current

### Writing Good Docs

- Use clear, concise language
- Provide examples
- Explain the "why" not just the "what"
- Keep formatting consistent

## Release Process

(For maintainers)

1. Update version in `package.json`
2. Update CHANGELOG.md
3. Create git tag: `git tag v1.0.0`
4. Push tag: `git push origin v1.0.0`
5. Publish to npm: `npm publish`
6. Create GitHub release

## Questions?

- Open a [Discussion](https://github.com/null0-ai/null0-cli/discussions)
- Join our community chat
- Email: hello@null0.dev

## Thank You!

Your contributions make null0 better for everyone. We appreciate your time and effort! 🙏
