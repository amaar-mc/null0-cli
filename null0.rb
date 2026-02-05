# Homebrew Formula for null0
# To publish: Create a tap repository (homebrew-null0) and place this formula there
# Users can then: brew tap null0-ai/null0 && brew install null0

class Null0 < Formula
  desc "Your AI clone - personal context for AI agents"
  homepage "https://github.com/null0-ai/null0-cli"
  url "https://registry.npmjs.org/null0/-/null0-0.1.0.tgz"
  sha256 "075166bb9895d865029871c62b77ab29398c6c7dc3e60784228cd47a9df64438" # shasum -a 256 null0-0.1.0.tgz
  license "MIT"

  depends_on "node"

  def install
    system "npm", "install", "-g", "--prefix=#{libexec}", "null0@#{version}"
    bin.install_symlink Dir["#{libexec}/bin/*"]
  end

  test do
    system "#{bin}/null0", "--version"
  end
end
