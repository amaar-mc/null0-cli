# Publishing Guide for null0

This guide covers how to publish null0 to npm and Homebrew.

## Prerequisites

1. npm account with publishing rights
2. GitHub repository set up
3. All changes committed and pushed

## Publishing to npm

### First Time Setup

1. Create an npm account at https://www.npmjs.com/signup
2. Login to npm:
   ```bash
   npm login
   ```

### Publishing Steps

1. Ensure all changes are committed:
   ```bash
   git status
   ```

2. Update version in package.json (follow semver):
   ```bash
   npm version patch  # for bug fixes
   npm version minor  # for new features
   npm version major  # for breaking changes
   ```

3. Build the project:
   ```bash
   npm run build
   ```

4. Test locally:
   ```bash
   npm link
   null0 --version
   null0 init
   ```

5. Publish to npm:
   ```bash
   npm publish
   ```

6. Verify the package:
   ```bash
   npm view null0
   ```

### Update README with Installation

Once published, users can install with:
```bash
npm install -g null0
```

## Publishing to Homebrew

Homebrew requires a tap (custom repository) for third-party formulas.

### Setup Homebrew Tap

1. Create a GitHub repository named `homebrew-null0`

2. Add the formula file:
   ```bash
   cp null0.rb ~/path/to/homebrew-null0/
   ```

3. Generate SHA256 for the npm tarball:
   ```bash
   npm pack
   shasum -a 256 null0-0.1.0.tgz
   ```

4. Update the `sha256` field in `null0.rb` with the hash

5. Update the `url` field with the actual npm registry URL

6. Commit and push the formula:
   ```bash
   cd ~/path/to/homebrew-null0
   git add null0.rb
   git commit -m "Add null0 formula"
   git push origin main
   ```

### Install via Homebrew

Users can now install with:
```bash
brew tap null0-ai/null0
brew install null0
```

## Pre-publish Checklist

- [ ] All tests passing (`npm test`)
- [ ] Build succeeds (`npm run build`)
- [ ] README is up to date
- [ ] package.json version is bumped
- [ ] CHANGELOG is updated
- [ ] Git tag matches package.json version
- [ ] All dependencies are correct
- [ ] Files field in package.json includes all necessary files
- [ ] bin field points to correct entry point

## Post-publish Checklist

- [ ] Test installation: `npm install -g null0`
- [ ] Verify command works: `null0 --version`
- [ ] Create GitHub release with release notes
- [ ] Update Homebrew formula if needed
- [ ] Announce release (Twitter, Discord, etc.)

## Version Strategy

Follow semantic versioning (semver):

- **Patch** (0.1.x): Bug fixes, minor improvements
- **Minor** (0.x.0): New features, non-breaking changes
- **Major** (x.0.0): Breaking changes

## Troubleshooting

### npm publish fails with "You do not have permission"

Solution: Verify you're logged in with the correct account:
```bash
npm whoami
```

### Homebrew formula doesn't work

1. Test the formula locally:
   ```bash
   brew install --build-from-source ./null0.rb
   ```

2. Check formula syntax:
   ```bash
   brew audit --new-formula null0.rb
   ```

### Package size is too large

Check what's being included:
```bash
npm pack --dry-run
```

Update `.npmignore` to exclude unnecessary files.

## Continuous Deployment

Consider setting up GitHub Actions for automated publishing:

1. Store npm token as GitHub secret
2. Create workflow that publishes on tag push
3. Automatically update Homebrew formula

See `.github/workflows/` for example configurations.
