#!/usr/bin/env bash
#
# null0 installation script
# Usage: curl -fsSL https://null0.ai/install.sh | bash
# Options:
#   NULL0_INSTALL_METHOD=auto|brew|npm
#   NULL0_VERSION=0.1.0
#

set -euo pipefail
IFS=$'\n\t'

BOLD='\033[1m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BOLD}null0 Installer${NC}\n"

INSTALL_METHOD="${NULL0_INSTALL_METHOD:-auto}"
NULL0_VERSION="${NULL0_VERSION:-}"

# Detect OS
OS="$(uname -s)"
ARCH="$(uname -m)"

echo -e "Detected: ${GREEN}${OS} ${ARCH}${NC}\n"

install_with_npm() {
    echo -e "${BOLD}Installing null0 via npm...${NC}\n"

    # Check for Node.js
    if ! command -v node &> /dev/null; then
        echo -e "${YELLOW}Node.js is not installed.${NC}"
        echo "null0 requires Node.js version 18 or higher."
        echo ""

        case "$OS" in
            Darwin*)
                echo "Install Node.js:"
                echo "  • Homebrew: brew install node"
                echo "  • Download: https://nodejs.org/"
                ;;
            Linux*)
                echo "Install Node.js:"
                echo "  • Ubuntu/Debian: sudo apt install nodejs npm"
                echo "  • Fedora: sudo dnf install nodejs"
                echo "  • Arch: sudo pacman -S nodejs npm"
                echo "  • Download: https://nodejs.org/"
                ;;
            *)
                echo "Install Node.js from: https://nodejs.org/"
                ;;
        esac

        return 1
    fi

    # Check Node version
    NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 18 ]; then
        echo -e "${RED}Error: Node.js version 18 or higher required (found v$NODE_VERSION)${NC}"
        echo "Update Node.js: https://nodejs.org/"
        return 1
    fi

    echo -e "✓ Node.js $(node -v) detected\n"

    # Check for npm
    if ! command -v npm &> /dev/null; then
        echo -e "${RED}Error: npm is not installed${NC}"
        return 1
    fi

    echo -e "✓ npm $(npm -v) detected\n"

    local package="null0"
    if [ -n "$NULL0_VERSION" ]; then
        package="null0@${NULL0_VERSION}"
    fi

    if npm install -g "$package"; then
        echo -e "\n${GREEN}✓ null0 installed successfully!${NC}\n"
        return 0
    fi

    echo -e "\n${RED}Error: Failed to install null0 via npm${NC}"
    echo "If you see EACCES errors, prefer a node version manager (nvm/volta/asdf)"
    echo "or set an npm global prefix to a user-writable directory."
    return 1
}

install_with_brew() {
    echo -e "${BOLD}Installing null0 via Homebrew...${NC}\n"

    if ! command -v brew &> /dev/null; then
        echo -e "${YELLOW}Homebrew not found.${NC}"
        return 1
    fi

    if ! brew tap null0-ai/null0; then
        echo -e "${RED}Error: Failed to add Homebrew tap${NC}"
        return 1
    fi

    if brew list null0 &> /dev/null; then
        if ! brew upgrade null0; then
            echo -e "${RED}Error: Failed to upgrade null0${NC}"
            return 1
        fi
    else
        if ! brew install null0; then
            echo -e "${RED}Error: Failed to install null0${NC}"
            return 1
        fi
    fi

    echo -e "\n${GREEN}✓ null0 installed successfully!${NC}\n"
    return 0
}

case "$INSTALL_METHOD" in
    brew)
        install_with_brew || exit 1
        ;;
    npm)
        install_with_npm || exit 1
        ;;
    auto)
        if [[ "$OS" == "Darwin"* ]] && command -v brew &> /dev/null; then
            if ! install_with_brew; then
                echo -e "${YELLOW}Falling back to npm...${NC}\n"
                install_with_npm || exit 1
            fi
        else
            install_with_npm || exit 1
        fi
        ;;
    *)
        echo -e "${RED}Error: Unknown NULL0_INSTALL_METHOD '$INSTALL_METHOD'${NC}"
        echo "Use: auto | brew | npm"
        exit 1
        ;;
esac

# Verify installation
if command -v null0 &> /dev/null; then
    NULL0_VERSION=$(null0 --version)
    echo -e "✓ null0 v${NULL0_VERSION} is ready\n"
else
    echo -e "${YELLOW}Warning: null0 command not found in PATH${NC}"
    echo "You may need to add npm global bin to your PATH:"
    echo "  export PATH=\"\$(npm bin -g):\$PATH\""
    echo ""
fi

# Next steps
echo -e "${BOLD}Next steps:${NC}\n"
echo "  1. Run: null0 init"
echo "  2. Follow the setup wizard"
echo "  3. Start chatting: null0 chat (or just: null0)"
echo ""
echo -e "For help: null0 --help"
echo -e "Documentation: https://github.com/null0-ai/null0-cli\n"
