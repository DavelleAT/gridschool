#!/usr/bin/env bash
# Installs one of Playwright's browsers and the system packages it needs, on GitHub's Ubuntu:  ci-browser.sh webkit
# The same as `playwright install --with-deps`, except that WebKit's 140 MB of packages usually arrive in 2 seconds and
# some days take 10 minutes, because the mirror GitHub points at is slow (12/9, 12/24). So the download gets a time
# limit, then goes on from Ubuntu's own servers. Nothing is installed until it's all here.
set -euo pipefail
browser=$1
limit=${2:-60}

npx playwright install "$browser" &
browser_download=$!

fetch() {
  sudo timeout "$1" apt-get update -qq || return 1
  # what Playwright would install and this machine doesn't have (it exits 1 when there's something to list)
  packages=$(npx playwright install-deps --dry-run "$browser" | sed -n 's/^  //p') || true
  [ -z "$packages" ] || sudo timeout "$1" apt-get install -y -qq --no-install-recommends --download-only $packages >/dev/null
}
if ! fetch "$limit"; then
  echo "::notice::The usual package mirror took over $limit seconds. Using the next one."
  sudo sed -i '/azure/d' /etc/apt/apt-mirrors.txt
  fetch 600 || true # and if that fails, the line below says why
fi
echo force-unsafe-io | sudo tee /etc/dpkg/dpkg.cfg.d/ci >/dev/null # no need to survive a power cut
if [ -n "${packages:-}" ]; then
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends $packages >/dev/null
fi
# nothing left to do, unless the list above came back empty by mistake
npx playwright install-deps --dry-run "$browser" || npx playwright install-deps "$browser"
wait "$browser_download"
