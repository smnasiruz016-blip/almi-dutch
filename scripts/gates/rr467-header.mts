// RR-467 gate (coordinator, 18 Dec 2026), in the build after rr458b-units-floor.mts.
//
// Bug seen live: the AlmiDutch header (desktop GlobalHeader and HeaderMobileMenu) always showed "Log in" and "Start
// practising free" to a signed-in learner. There was no session check and no /api/me route. Fix = the network's RR-452
// pattern as shipped in almi-swedish (RR-444): /api/me says only {loggedIn}, a useSignedIn() hook asks it once per page,
// and the client piece HeaderAuthNav (desktop) and HeaderMobileMenu (mobile) pick their links from header-nav.ts.
//   H1 ME        src/app/api/me/route.ts exists, uses the repo's own getCurrentUser() from @/lib/auth, answers only
//                { loggedIn: Boolean(user) } with Cache-Control no-store, and names nothing else about the user
//   H2 HOOK      src/components/useSignedIn.ts is a client hook that fetches "/api/me" (no-store) and reads loggedIn === true
//   H3 DESKTOP   GlobalHeader stays a server component, renders <HeaderAuthNav />, and has no fixed Log in / sign-up link;
//                HeaderAuthNav is a client piece that uses useSignedIn() + navFor() and hides "Start practising free" signed in
//   H4 MOBILE    HeaderMobileMenu uses useSignedIn() + navFor(signedIn), has no fixed nav list, and hides "Start practising
//                free" signed in
//   H5 STATE     navFor(true) shows Account (/account) and no Log in; navFor(false) shows Log in and no Account; the
//                pages linked exist (/account, /mock, /practice, /login, /signup)
//
//   npx tsx scripts/gates/rr467-header.mts              → GREEN or RED with the rule that failed
//   npx tsx scripts/gates/rr467-header.mts --red=all    → each injected fault must turn the gate RED by its own rule
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = join(import.meta.dirname, "..", "..");
const ME = "src/app/api/me/route.ts";
const HOOK = "src/components/useSignedIn.ts";
const HEADER = "src/components/GlobalHeader.tsx";
const AUTHNAV = "src/components/HeaderAuthNav.tsx";
const MOBILE = "src/components/HeaderMobileMenu.tsx";
const NAV = "src/components/header-nav.ts";
const FILES = [ME, HOOK, HEADER, AUTHNAV, MOBILE, NAV];
const PAGES: Record<string, string> = {
  "/account": "src/app/(app)/account/page.tsx",
  "/practice": "src/app/(app)/practice/page.tsx",
  "/mock": "src/app/mock/page.tsx",
  "/login": "src/app/(auth)/login/page.tsx",
  "/signup": "src/app/(auth)/signup/page.tsx",
};

type Item = { label: string; href: string };
interface World {
  src: Map<string, string | undefined>;
  navFor: ((s: boolean) => readonly Item[]) | undefined;
  pages: Map<string, boolean>;
}

// header-nav.ts is loaded if it exists, so that on a tree without it the gate fails by rule H5, not by a crash.
let navLoaded: ((s: boolean) => readonly Item[]) | undefined;
if (existsSync(join(ROOT, NAV))) {
  const m = (await import(pathToFileURL(join(ROOT, NAV)).href)) as Record<string, unknown>;
  if (typeof m.navFor === "function") navLoaded = m.navFor as (s: boolean) => readonly Item[];
}

const read = (p: string) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n") : undefined);
function load(): World {
  return {
    src: new Map(FILES.map((p) => [p, read(p)] as [string, string | undefined])),
    navFor: navLoaded,
    pages: new Map(Object.entries(PAGES).map(([h, p]) => [h, existsSync(join(ROOT, p))] as [string, boolean])),
  };
}
// code only: comments removed (JSX {/* */}, block and line comments), so a comment that says "Log in" is not a link
const code = (s: string | undefined) =>
  (s ?? "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/[^\n]*$/gm, "");
const isClient = (s: string | undefined) => /^\s*["']use client["'];?/.test(s ?? "");
// a "Start practising free" link that sits inside `signedIn ? null : (` … `)`
const ctaGuarded = (s: string) => /signedIn\s*\?\s*null\s*:\s*\(\s*<Link[\s\S]*?Start practising free[\s\S]*?<\/Link>\s*\)/.test(s);

function check(w: World): [string, string][] {
  const bad: [string, string][] = [];
  // H1
  const meRaw = w.src.get(ME);
  if (meRaw === undefined) bad.push(["H1", `${ME} does not exist: the header cannot ask whether the visitor is signed in`]);
  else {
    const me = code(meRaw);
    if (!/import\s*\{\s*getCurrentUser\s*\}\s*from\s*["']@\/lib\/auth["']/.test(me) || !/await\s+getCurrentUser\(\)/.test(me))
      bad.push(["H1", `${ME} does not use the repo's own getCurrentUser() from @/lib/auth`]);
    const bodies = [...me.matchAll(/NextResponse\.json\(\s*(\{[^}]*\})/g)].map((m) => m[1].replace(/\s+/g, " ").trim());
    if (bodies.length !== 1 || !/^\{ ?loggedIn: Boolean\(user\) ?\}$/.test(bodies[0]))
      bad.push(["H1", `${ME} does not answer exactly { loggedIn: Boolean(user) }: ${JSON.stringify(bodies)}`]);
    if (/\buser\s*[?!]?\.\s*\w+|\b(?:email|name|plan)\s*:/.test(me)) bad.push(["H1", `${ME} says more than whether someone is signed in: ${me.match(/\buser\s*[?!]?\.\s*\w+|\b(?:email|name|plan)\s*:/)![0]}`]);
    if (!/["']Cache-Control["']\s*:\s*["']no-store["']/.test(me)) bad.push(["H1", `${ME} is not Cache-Control: no-store`]);
    if (!/export\s+const\s+dynamic\s*=\s*["']force-dynamic["']/.test(me)) bad.push(["H1", `${ME} is not force-dynamic (a cached answer would show one learner's state to all)`]);
  }
  // H2
  const hookRaw = w.src.get(HOOK);
  if (hookRaw === undefined) bad.push(["H2", `${HOOK} does not exist`]);
  else {
    const hook = code(hookRaw);
    if (!isClient(hookRaw)) bad.push(["H2", `${HOOK} is not a client module ("use client")`]);
    if (!/export\s+function\s+useSignedIn\s*\(/.test(hook)) bad.push(["H2", `${HOOK} does not export useSignedIn()`]);
    if (!/fetch\(\s*["']\/api\/me["']\s*,\s*\{\s*cache:\s*["']no-store["']/.test(hook)) bad.push(["H2", `${HOOK} does not fetch "/api/me" with cache no-store`]);
    if (!/\.loggedIn\s*===\s*true/.test(hook)) bad.push(["H2", `${HOOK} does not read loggedIn === true`]);
  }
  // H3
  const headerRaw = w.src.get(HEADER) ?? "";
  const header = code(headerRaw);
  if (isClient(headerRaw)) bad.push(["H3", `${HEADER} is a client component: the header shell must stay server-renderable`]);
  if (/href=\{?["']\/login["']|label:\s*["']Log in["']|Start practising free|GET_STARTED_HREF|PRODUCT_NAV/.test(header))
    bad.push(["H3", `${HEADER} has a fixed link that ignores sign-in state: ${header.match(/href=\{?["']\/login["']|label:\s*["']Log in["']|Start practising free|GET_STARTED_HREF|PRODUCT_NAV/)![0]}`]);
  if (!/<HeaderAuthNav\s*\/>/.test(header) || !/import\s*\{\s*HeaderAuthNav\s*\}\s*from\s*["']\.\/HeaderAuthNav["']/.test(header))
    bad.push(["H3", `${HEADER} does not render the session-aware <HeaderAuthNav />`]);
  const authRaw = w.src.get(AUTHNAV);
  if (authRaw === undefined) bad.push(["H3", `${AUTHNAV} does not exist`]);
  else {
    const auth = code(authRaw);
    if (!isClient(authRaw)) bad.push(["H3", `${AUTHNAV} is not a client piece ("use client")`]);
    if (!/=\s*useSignedIn\(\)/.test(auth) || !/navFor\(signedIn\)\.map/.test(auth)) bad.push(["H3", `${AUTHNAV} does not pick its links with navFor(useSignedIn())`]);
    if (!ctaGuarded(auth)) bad.push(["H3", `${AUTHNAV} shows "Start practising free" also when signed in`]);
  }
  // H4
  const mobRaw = w.src.get(MOBILE) ?? "";
  const mob = code(mobRaw);
  if (!/=\s*useSignedIn\(\)/.test(mob) || !/navFor\(signedIn\)\.map/.test(mob)) bad.push(["H4", `${MOBILE} does not pick its links with navFor(useSignedIn()): ${mob.match(/\b[A-Z_]+_NAV\.map/)?.[0] ?? "no session-aware list"}`]);
  if (/PRODUCT_NAV|from\s*["']\.\/GlobalHeader["']/.test(mob)) bad.push(["H4", `${MOBILE} still reads the fixed PRODUCT_NAV list from GlobalHeader`]);
  if (/Start practising free/.test(mob) && !ctaGuarded(mob)) bad.push(["H4", `${MOBILE} shows "Start practising free" also when signed in`]);
  // H5
  if (!w.navFor) bad.push(["H5", `${NAV} is missing or does not export navFor(): no signed-in link list`]);
  else {
    const inn = w.navFor(true);
    const out = w.navFor(false);
    const has = (l: readonly Item[], href: string, label: string) => l.some((i) => i.href === href || i.label === label);
    if (!inn.some((i) => i.href === "/account" && i.label === "Account")) bad.push(["H5", `signed in, the header shows ${inn.map((i) => i.label).join(", ")} (no Account → /account)`]);
    if (has(inn, "/login", "Log in") || has(inn, "/signup", "Start practising free")) bad.push(["H5", `signed in, the header still shows Log in / Start practising free: ${inn.map((i) => i.label).join(", ")}`]);
    if (!out.some((i) => i.href === "/login" && i.label === "Log in") || has(out, "/account", "Account")) bad.push(["H5", `signed out, the header shows ${out.map((i) => i.label).join(", ")} (want Log in, no Account)`]);
    for (const i of [...inn, ...out]) if (!w.pages.get(i.href)) bad.push(["H5", `the header links to ${i.href}, which has no page (${PAGES[i.href] ?? "unknown route"})`]);
  }
  for (const h of ["/signup", "/account"]) if (!w.pages.get(h)) bad.push(["H5", `${h} has no page (${PAGES[h]})`]);
  return bad;
}

const edit = (p: string, a: string | RegExp, b: string) => (w: World) => {
  const s = w.src.get(p)!;
  const t = s.replace(a, b);
  if (t === s) throw new Error(`fault could not be injected into ${p}: ${a}`);
  w.src.set(p, t);
};
const nav = (f: (s: boolean) => Item[]) => (w: World) => { w.navFor = f; };
const OUT: Item[] = [{ label: "Practice", href: "/practice" }, { label: "Log in", href: "/login" }];
const FAULTS: Record<string, [string, (w: World) => void]> = {
  "me-missing": ["H1", (w) => { w.src.set(ME, undefined); }],
  "me-email": ["H1", edit(ME, "{ loggedIn: Boolean(user) }", "{ loggedIn: Boolean(user), email: user?.email }")],
  "me-user": ["H1", edit(ME, "{ loggedIn: Boolean(user) }", "{ user }")],
  "me-cached": ["H1", edit(ME, '"Cache-Control": "no-store"', '"Cache-Control": "public, max-age=60"')],
  "me-static": ["H1", edit(ME, 'export const dynamic = "force-dynamic";', "")],
  "me-other-auth": ["H1", edit(ME, /import \{ getCurrentUser \} from "@\/lib\/auth";/, 'import { getCurrentUser } from "./session";')],
  "hook-missing": ["H2", (w) => { w.src.set(HOOK, undefined); }],
  "hook-other-url": ["H2", edit(HOOK, 'fetch("/api/me"', 'fetch("/api/session"')],
  "hook-truthy": ["H2", edit(HOOK, "d.loggedIn === true", "Boolean(d)")],
  "header-client": ["H3", (w) => { w.src.set(HEADER, `"use client";\n${w.src.get(HEADER)}`); }],
  "header-fixed-login": ["H3", edit(HEADER, "<HeaderAuthNav />", '<Link href="/login">Log in</Link>')],
  "header-no-authnav": ["H3", edit(HEADER, "<HeaderAuthNav />", "<div />")],
  "authnav-cta-always": ["H3", edit(AUTHNAV, "{signedIn ? null : (", "{(")],
  "authnav-fixed": ["H3", edit(AUTHNAV, "navFor(signedIn).map", "navFor(false).map")],
  "mobile-fixed": ["H4", edit(MOBILE, "navFor(signedIn).map", "PRODUCT_NAV.map")],
  "mobile-no-hook": ["H4", edit(MOBILE, "const signedIn = useSignedIn();", "const signedIn = false;")],
  "mobile-cta-always": ["H4", edit(MOBILE, "{signedIn ? null : (", "{(")],
  "nav-missing": ["H5", (w) => { w.navFor = undefined; }],
  "nav-login-signed-in": ["H5", nav((s) => (s ? [...OUT, { label: "Account", href: "/account" }] : OUT))],
  "nav-no-account": ["H5", nav((s) => (s ? [{ label: "Practice", href: "/practice" }, { label: "Mock tests", href: "/mock" }] : OUT))],
  "nav-account-out": ["H5", nav(() => [...OUT, { label: "Account", href: "/account" }])],
  "nav-dead-link": ["H5", nav((s) => (s ? [{ label: "Account", href: "/dashboard" }, { label: "Account", href: "/account" }] : OUT))],
  "account-page-gone": ["H5", (w) => { w.pages.set("/account", false); }],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (red) {
  const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
  let ok = 0;
  for (const n of names) {
    const [rule, inject] = FAULTS[n];
    const w = load();
    inject(w);
    const hit = check(w).filter(([r]) => r === rule);
    if (hit.length) { ok++; console.log(`RED   --red=${n.padEnd(20)} → ${rule}  ${hit[0][1]}`); } else console.log(`✗ --red=${n} did NOT turn ${rule} red`);
  }
  if (ok !== names.length) process.exit(1);
  console.log(`✓ all ${ok} injected fault(s) turned the gate RED by their own rule`);
} else {
  const w = load();
  console.log(`=== RR-467 header sign-in gate — ${FILES.filter((p) => w.src.get(p) !== undefined).length}/${FILES.length} files ===`);
  const bad = check(w);
  if (bad.length) {
    for (const [r, m] of bad.slice(0, 30)) console.error(`✗ ${r}  ${m}`);
    const by = [...new Set(bad.map(([r]) => r))].join(", ");
    console.error(`RED — ${bad.length} problem(s) (${by})`);
    process.exit(1);
  }
  const inn = w.navFor!(true).map((i) => i.label).join(" · ");
  const out = w.navFor!(false).map((i) => i.label).join(" · ");
  console.log(`✓ H1 /api/me says only loggedIn (no-store) · H2 useSignedIn asks /api/me · H3 desktop HeaderAuthNav · H4 mobile menu · H5 signed in: ${inn} | signed out: ${out} + Start practising free`);
}
