#!/bin/bash
# Run from the frontend root. Keep the staging overlay out of the regular Next build.
set -eu
umask 077
target="${1:?Use a new, absolute temporary build directory}"
[[ "$target" = /* ]] && [[ ! -e "$target" ]] || exit 1
mkdir "$target"
mkdir -p "$target/frontend/apps/web" "$target/pages"
ln -s "$PWD/node_modules" "$target/frontend/node_modules"
ln -s "$PWD/packages" "$target/frontend/packages"
cp package.json pnpm-lock.yaml pnpm-workspace.yaml "$target/frontend/"
web="$target/frontend/apps/web"
cp -R apps/web/{app,src,public,node_modules,*.json,*.ts,*.js} "$web/"
cp -R functions "$target/pages/"
cp -R staging-review/functions/review-api "$target/pages/functions/"
cp staging-review/{wrangler.toml,gateway.mjs,sanitize.mjs} "$target/pages/"
cp staging-review/{Directory,ReadOnlyControls}.tsx "$web/src/components/"
cp staging-review/_headers "$web/public/"
cd "$web"
node <<'JS'
const fs = require('node:fs');
function replace(path, before, after) {
  const source = fs.readFileSync(path, 'utf8');
  const result = source.replace(before, after);
  if (result === source) throw new Error('Review staging integration in ' + path);
  fs.writeFileSync(path, result);
}
replace('src/context/AppProviders.tsx', "import { ReactNode }", "import Directory from '@/src/components/Directory';\nimport { ReactNode }");
replace('src/context/AppProviders.tsx', '<ApiProvider>{children}', '<ApiProvider><Directory>{children}</Directory>');
replace('app/auth/google/page.tsx', "router.push('/my');", `const page = sessionStorage.getItem('review-return');
          sessionStorage.removeItem('review-return');
          const dest = new URL(page || '/my', location.origin);
          router.push(dest.origin === location.origin && !dest.pathname.startsWith('//') ? dest.pathname + dest.search : '/my');`);
const chat = 'src/components/chat/ChatRoomModal.tsx';
replace(chat, 'await selectRoom(roomId);', 'await loadHistory({ chat_room_id: roomId });');
replace(chat, 'isLoading || !isConnected ?', 'isLoading ?');
replace(chat, '연결 중입니다...', '읽기 전용');
replace(chat, '채팅방에 연결된 후 메시지를 보낼 수 있습니다.', '운영 백업에서는 채팅 기록만 볼 수 있습니다.');
// The gateway supplies width-limited CDN URLs. Applying the normal image helpers
// again would crop wide logos to squares or append a second size suffix.
for (const path of [
  'app/page.tsx', 'app/news/page.tsx', 'app/group/page.tsx',
  'src/components/group/GroupModal.tsx', 'src/components/community/PostModal.tsx',
  'src/components/landing/SponsorModal.tsx', 'src/components/landing/LinkModal.tsx',
]) {
  replace(path, /src=\{get(?:Image|Thumbnail)Url\(((?:sponsor|link|form|group|project)\.\w+|imageUrl), \d+\)\}/g,
    'src={$1} crossOrigin="anonymous" referrerPolicy="no-referrer"');
}
replace('src/components/community/PostModal.tsx', "window.open(imageUrl, '_blank')",
  "window.open(imageUrl.replace(/=w640$/, '=w1600'), '_blank', 'noopener,noreferrer')");
// The admin list omits thumbnail_url. Use the same admin-gated snapshot list as PROJECT.
replace('app/admin/project/page.tsx', 'fetchProjectsForAdmin,', 'fetchProjects,');
replace('app/admin/project/page.tsx', /fetchProjectsForAdmin\(\)/g, 'fetchProjects({ page: 1, size: 100 })');
replace('app/page.tsx', /parent\.innerHTML = [\s\S]*?\x60;/, 'parent.textContent = sponsor.name;');
replace('next.config.ts', "output: 'export',", "output: 'export', compiler: { removeConsole: true },");
JS
export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_API_URI=https://prometheus-web-staging.pages.dev/review-api
export NEXT_PUBLIC_FRONT_URI=https://prometheus-web-staging.pages.dev
../../node_modules/.bin/next build
cp -R out "$target/pages/site"
