What's there
Channel talent-home experiment (`attempt-3-channel-try-2`): channel URLs now open an identity-led Overview with live/next/latest watch panel, recent uploads, language-filtered clips, collabs, description/topics and Musicdex. Directory cards lead into the same visual treatment. Deep archive tabs remain paginated. See dev-docs-handoff/channel-talent-home.md for design, data rules, visual review and limitations.
Stack: React 19, Vite 8, TypeScript 6, Tailwind 4, shadcn preset bbazw9o, react-router, TanStack Query, zustand. Vuetify/MDI are gone, and I swapped the lucide icons inside the shadcn components for iconx ones. 86 iconx components: Phosphor for interface icons, Ionicons for brand logos and media glyphs.
Layout: full-width header with the Holodex org switcher, search and user menu; a sidebar that collapses to an icon rail, with the favorites list; bottom nav and a drawer on phones.
Home / Favorites: Live·Upcoming / Archive / Clips tabs, five view modes (three grid sizes, list, compact list), and the feed filters from the old UI. Live and lists use v3/live and v3/videos.
Search: header bar with autocomplete for channels, topics, orgs and pasted YouTube links. The page keeps its whole state in the URL and still reads old CSV-style links. It runs on v3 search.
Settings: language, theme, browsing, feed filters, blocked channels, reset, and configurable timezones for video timestamp tooltips. Common Asian zones and Paris have abbreviation mappings; other zones use browser formatting.
Theme: primary defaults to aqua-iro pink (#f06292), with 24 talent presets plus a custom picker. Surfaces are computed in OKLCH from the primary: the base hue is the cooler of its two triadic partners, which for pink gives Holodex's own sky blue. Settings can override all 31 colors, including opacity, separately for light and dark mode; individual colors or the active palette can be reset to computed defaults. The palette code is in src/lib/theme/palette.ts.
Watch: native Twitch IDs (tw:...) and supported Twitch links have a basic embedded player, with source-aware cards and menu links. The rest of the watch experience is still pending.
Multiview: rebuilt as a full-window route outside the app shell, with a single edit mode instead of pausing cells to edit them. See docs/multiview.md. Also brought over TLdex (live and archive translations, on socket.io-client) since multiview's TL cells need it.
Video editing: /edit/video/:id for topic, participants and songs, open to any logged-in account within what it's allowed to change. Three ways of authoring songs to compare, by URL: /music/setlist, /music/timeline and /music/capture. See docs/video-editing.md. Not yet exercised in a browser or against the real API.
Build: the bundle visualizer produces stats.html; rollup-plugin-visualizer supports Rolldown despite its name. Editing dialogs load on demand, and cmdk-base replaced cmdk and its Radix dependencies.
i18n: all 20 existing locale files are used as they are; new strings went into en/ui.yml only and fall back to English elsewhere.
Things you should know
The Vue app moved to legacy/ as git renames, for reference only. It is not runnable from there, because the locales stayed at src/locales for Crowdin.
Channels: ported the directory and profiles from next to attempt-3-channels. Grouped grid/list organization browsing, subscriber/view sorting, favorite/block controls, profile banners, Videos/Clips/Collabs/About, Musicdex and social links. Supports /channel, /channels and /org/:org/channels. Related feeds resolve handles through canonical IDs. Missing imagery has themed/initial fallbacks and absent stats stay unknown. Two independent design branches are planned in dev-docs-handoff/channel-design-experiments.md.
Playlists: /playlist and /playlist/:id, plus "Add to playlist" in the video menu and the selection tray. They play in the Musicdex player bar; the watch page still has to pick up ?playlist=. See dev-docs-handoff/video-playlists.md. Not yet exercised in a browser.
Unported routes (TL script tools, placeholder submission, and non-Twitch watch pages) show a stopgap page linking to the same path on holodex.net.
Login page: a minimal one supports Google, Discord, and the Twitter return path. The user tried login and reported that it works.
Existing users: first run imports settings, org, theme and login from the old holodex-v2 localStorage. Also untested against real old data.
Comment search still uses v2/search/commentSearch (no v3 equivalent). That route times out on the local database after 30s, so I could not see results render.
Dropped: the husky pre-commit hook (it ran the old lint-staged config) and the playlist button in the header.
Not done yet
Service worker: the new build has none. Browsers that have the old UI's service worker will probably keep serving the cached Vue app after a deploy unless a self-unregistering sw.js ships.
CI: the PR workflow runs npm run lint:check, which doesn't exist in the new package.json yet. A serve alias is missing too.
Docs and editor config: README and .vscode/extensions.json still describe the Vue setup.
Unused shadcn components: some may still have no importers; the command component is now used by the org selector.
Performance: "All Vtubers" returns about 900 live cards; I haven't measured how that renders.
Small visual nit: the "Complement" label in the palette preview on Settings is truncated.
