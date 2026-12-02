'use strict';

// Execute the real reviewer and billing modules in disposable VM windows.
// Sentinels stand in for existing player/course/recovery data. No browser,
// device profile, network, Google service, purchase, or paid API is used.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const project = path.resolve(__dirname, '..');
const root = process.env.LM_REVIEWER_TEST_ROOT || path.join(project, 'web');
const reviewerSource = fs.readFileSync(path.join(root, 'play-reviewer.js'), 'utf8');
const billingSource = fs.readFileSync(path.join(root, 'play-billing.js'), 'utf8');
const runtimeSource = fs.readFileSync(path.join(root, 'play-runtime.js'), 'utf8');
const checks = [];
const plain = value => JSON.parse(JSON.stringify(value));

function storage(initial) {
  const records = new Map(Object.entries(initial)), calls = [];
  return { records, calls, api: {
    get length() { calls.push(['length']); return records.size; },
    key(index) { calls.push(['key', index]); return [...records.keys()][index] ?? null; },
    getItem(key) { calls.push(['get', String(key)]); return records.get(String(key)) ?? null; },
    setItem(key, value) { calls.push(['set', String(key)]); records.set(String(key), String(value)); },
    removeItem(key) { calls.push(['remove', String(key)]); records.delete(String(key)); },
    clear() { calls.push(['clear']); records.clear(); }
  } };
}
function node() {
  const item = { hidden: false, disabled: false, dataset: {}, style: {}, textContent: '', focus() {},
    setAttribute() {}, removeAttribute() {}, appendChild() {}, append() {}, prepend() {}, addEventListener() {}, remove() {},
    classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} } };
  Object.defineProperty(item, 'innerHTML', { get() { return this.html || ''; }, set(html) {
    this.html = html; this.buttons = [];
    for (const match of html.matchAll(/<button\b([^>]*)>(.*?)<\/button>/gs)) {
      const attributes = match[1], button = node();
      button.disabled = /\bdisabled\b/.test(attributes);
      button.id = attributes.match(/\bid="([^"]+)"/)?.[1];
      const product = attributes.match(/\bdata-play-product="([^"]*)"/);
      if (product) button.dataset.playProduct = product[1];
      this.buttons.push(button);
    }
  } });
  item.querySelector = selector => selector === 'h1' ? node() : item.buttons?.find(button => '#' + button.id === selector) || node();
  item.querySelectorAll = selector => selector === '[data-play-product]' ? (item.buttons || []).filter(button => 'playProduct' in button.dataset) : [];
  return item;
}
function fixture({ demo = false, query, failInstall, initialLocal, initialSession, profile = { id: 'existing-player', name: 'Existing player' }, saveResult = true, saveThrows = false, saveUndefined = false, courseRetryResult = true, courseRetryThrows = false } = {}) {
  const initial = initialLocal || {
    jm_profiles: '[{"id":"existing-player","name":"Existing player","playEdition":true}]',
    jm_active_profile: 'existing-player', jm_profile_existing_player: '{"xp":17,"level":4}',
    'jm_profile_existing-player': '{"xp":17,"level":4,"notebook":[{"text":"Keep this note"}]}',
    'lm_multilingual_functional_preview_v1:local:Existing player': '{"known":"en","learning":"es","progress":{"es":{"xp":91}}}',
    'jm_v6_snapshots_existing-player': '[{"at":100,"state":{"xp":8}}]'
  };
  const local = storage(initial), session = storage(initialSession || { unrelated: 'session sentinel' });
  const beforeLocal = [...local.records], beforeSession = [...session.records];
  const events = [], navigations = [], bridgeCalls = [], listeners = [], timers = [], errors = [];
  let href = 'https://appassets.androidplatform.net/assets/index.html' + (query ?? (demo ? '?lang=ja&reviewer=demo#mine' : '?lang=ja#mine'));
  const location = { get href() { return href; }, set href(value) { href = new URL(String(value), href).href; navigations.push(['href', href]); },
    get search() { return new URL(href).search; }, get hash() { return new URL(href).hash; },
    get origin() { return new URL(href).origin; }, get pathname() { return new URL(href).pathname; },
    assign(value) { href = new URL(String(value), href).href; navigations.push(['assign', href]); },
    replace(value) { href = new URL(String(value), href).href; navigations.push(['replace', href]); }, reload() { navigations.push(['reload', href]); } };
  const app = node(), document = { readyState: 'loading', visibilityState: 'visible', activeElement: node(),
    body: { appendChild(value) { document.panel = value; }, insertAdjacentHTML() {} },
    createElement: node, querySelector: selector => selector === '.app' ? app : null,
    querySelectorAll: () => [], getElementById: () => null,
    addEventListener(type, action) { listeners.push([type, action]); } };
  const context = { URL, URLSearchParams, Map, Set, Date, JSON, Math, Object, String, Number, Boolean, Array,
    console: { log() {}, warn(...args) { errors.push(args); }, error(...args) { errors.push(args); } },
    document, location, crypto: { randomUUID: () => 'disposable-uuid' },
    Event: class { constructor(type) { this.type = type; } }, CustomEvent: class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } },
    setInterval(action) { timers.push(action); return timers.length; }, setTimeout(action) { timers.push(action); return timers.length; },
    clearInterval() {}, clearTimeout() {}, confirm: () => true, alert(value) { errors.push(value); },
    activeProfileId: profile?.id || null, state: { xp: 17, level: 4, v6: { supporterTier: 0 } },
    readProfiles: () => profile ? [profile] : [], profileStorageKey: id => 'jm_profile_' + id,
    save() { bridgeCalls.push('save'); if (saveThrows) throw Error('Disposable save failure'); return saveUndefined ? undefined : saveResult; },
    japaneseMinerActiveProfile: () => profile, dispatchEvent(event) { events.push(event); }, addEventListener() {} };
  context.window = context;
  context.LanguageMinerPlay = { save: context.save };
  context.LanguageMinerCourseCloud = { retryPendingCurrent() { bridgeCalls.push('retry-courses'); if (courseRetryThrows) throw Error('Disposable course write failure'); return courseRetryResult; } };
  context.LanguageMinerAndroid = { billingRefresh() { bridgeCalls.push('refresh'); }, billingBuy(id) { bridgeCalls.push('buy:' + id); }, billingManage() { bridgeCalls.push('manage'); }, saveBackup() { bridgeCalls.push('export'); } };
  context.stop = () => bridgeCalls.push('stop-loading');
  context.setJapaneseMinerVerifiedSupporterEntitlement = entitlement => { context.entitlement = plain(entitlement); };
  Object.defineProperty(context, 'localStorage', { configurable: failInstall !== 'local', enumerable: true, get: () => local.api });
  Object.defineProperty(context, 'sessionStorage', { configurable: failInstall !== 'session', enumerable: true, get: () => session.api });
  vm.createContext(context);
  vm.runInContext(reviewerSource, context, { filename: 'play-reviewer.js' });
  return { context, local, session, beforeLocal, beforeSession, events, navigations, bridgeCalls, listeners, timers, errors, app, document,
    run(source, filename) { return vm.runInContext(source, context, { filename }); },
    originalUntouched() { assert.deepEqual([...local.records], beforeLocal); assert.deepEqual([...session.records], beforeSession); },
    originalUnaccessed() { assert.deepEqual(local.calls, []); assert.deepEqual(session.calls, []); } };
}
async function check(name, action) { await action(); checks.push(name); console.log('PASS:', name); }
function functionSource(source, name) {
  const marker = 'function ' + name + '(', start = source.indexOf(marker);
  assert(start >= 0, 'Actual function exists: ' + name);
  const open = source.indexOf('{', start); let depth = 1, end = open + 1;
  while (depth && end < source.length) { if (source[end] === '{') depth++; if (source[end] === '}') depth--; end++; }
  assert.equal(depth, 0); return source.slice(start, end);
}

(async () => {
  await check('normal launch neither reads nor replaces normal storage; ordinary access stays free', () => {
    const f = fixture(); assert.equal(f.context.LanguageMinerPlayReviewer.active(), false);
    assert.equal(f.context.localStorage, f.local.api); assert.equal(f.context.sessionStorage, f.session.api);
    assert.equal(f.context.LanguageMinerPlayAccess.tier(), 0);
    f.context.LanguageMinerPlayReviewer.seed();
    f.originalUnaccessed(); f.originalUntouched();
  });
  for (const query of ['?reviewer=other', '?reviewer=true', '?reviewer=Demo', '?demo=reviewer']) {
    await check('only the explicit reviewer demo URL activates: ' + query, () => {
      const f = fixture({ query }); assert.equal(f.context.LanguageMinerPlayReviewer.active(), false); f.originalUnaccessed();
    });
  }
  await check('demo owns both ephemeral stores; writes/removes/clear cannot read or alter existing profiles, courses, snapshots, or session data', () => {
    const f = fixture({ demo: true }), { localStorage: local, sessionStorage: session } = f.context;
    assert.equal(f.context.LanguageMinerPlayReviewer.active(), true);
    assert.notEqual(local, f.local.api); assert.notEqual(session, f.session.api);
    assert.equal(local.getItem('jm_profiles'), null); assert.equal(session.getItem('unrelated'), null);
    local.setItem('sample', 42); local.setItem('other', 'value'); assert.equal(local.getItem('sample'), '42');
    assert.equal(local.length, 2); assert.equal(local.key(0), 'sample'); assert.equal(local.key(999), null);
    local.removeItem('sample'); assert.equal(local.getItem('sample'), null); local.clear(); assert.equal(local.length, 0);
    session.setItem('token', 'demo only'); session.clear(); assert.equal(session.length, 0);
    f.originalUnaccessed(); f.originalUntouched();
  });
  for (const failInstall of ['local', 'session']) {
    await check('failed ' + failInstall + ' facade installation cannot activate reviewer privileges or modify normal storage', () => {
      const f = fixture({ demo: true, failInstall }); assert.equal(f.context.LanguageMinerPlayReviewer.active(), false);
      assert.equal(f.context.LanguageMinerPlayAccess.tier(), 0);
      assert(f.bridgeCalls.includes('stop-loading')); assert.equal(new URL(f.context.location.href).pathname, '/assets/play-reviewer-unavailable.html');
      assert(!/<script\b/i.test(fs.readFileSync(path.join(root, 'play-reviewer-unavailable.html'), 'utf8')), 'Fallback loads no game or storage scripts');
      f.originalUnaccessed(); f.originalUntouched();
    });
  }
  await check('seed creates a dedicated rich demo, with all eight arcade games and no administrator identity', () => {
    const f = fixture({ demo: true }); f.context.LanguageMinerPlayReviewer.seed();
    const profiles = JSON.parse(f.context.localStorage.getItem('jm_profiles'));
    assert.equal(profiles.length, 1); assert.equal(profiles[0].id, 'review-demo-20261015');
    assert.equal(f.context.localStorage.getItem('jm_active_profile'), profiles[0].id);
    const state = JSON.parse(f.context.localStorage.getItem('jm_profile_' + profiles[0].id));
    assert.equal(state.level, 200); assert.equal(state.placementUnlockedThrough, 6);
    assert.equal(state.gemInventory.Agate, 1e12);
    assert.deepEqual([...state.v6.arcadeOwned].sort(), ['memory', 'matching', 'shooter', 'echo', 'grammar', 'treasure', 'crystal-memory', 'impostor'].sort());
    assert(!profiles[0].cloudUserId); assert(!profiles[0].email); assert.notEqual(state.developerInfiniteHearts, true);
    f.originalUnaccessed(); f.originalUntouched();
  });
  await check('demo reset/reload discards demo state; a fresh normal launch restores original storage without merging grants', () => {
    const f = fixture({ demo: true }); f.context.LanguageMinerPlayReviewer.seed();
    f.context.localStorage.setItem('jm_profile_review-demo-20261015', '{"level":999}');
    f.context.LanguageMinerPlayReviewer.reset(); assert(f.navigations.length);
    const fresh = fixture({ demo: true }); fresh.context.LanguageMinerPlayReviewer.seed();
    assert.equal(JSON.parse(fresh.context.localStorage.getItem('jm_profile_review-demo-20261015')).level, 200);
    const normal = fixture(); assert.equal(normal.context.LanguageMinerPlayReviewer.active(), false);
    normal.originalUntouched(); f.originalUnaccessed(); f.originalUntouched();
  });
  await check('all 17 actual installed language packs receive unlocked demo courses without administrator identity or fake mastery', () => {
    const f = fixture({ demo: true });
    const installed = path.join(process.env.LM_REVIEWER_TEST_STAGED === '1' ? root : require('./web-source.cjs').root, 'additional-language-packs.js');
    f.run(fs.readFileSync(installed, 'utf8'), 'actual-additional-language-packs.js'); f.context.LanguageMinerPlayReviewer.seed();
    const settings = JSON.parse(f.context.localStorage.getItem('lm_multilingual_functional_preview_v1:local:review-demo-20261015'));
    assert.equal(Object.keys(settings.progress).length, 17);
    for (const [language, progress] of Object.entries(settings.progress)) {
      assert.equal(progress.placementUnlockedThrough, 6, language); assert.equal(settings.placements[language].status, 'tested', language);
      assert.deepEqual(progress.courseMastery, {}, 'No fabricated independent recall results: ' + language);
    }
    f.originalUnaccessed(); f.originalUntouched();
  });
  for (const [name, options] of [['save returned false', { saveResult: false }], ['save returned null', { saveResult: null }], ['save returned undefined', { saveUndefined: true }], ['save threw', { saveThrows: true }]]) {
    await check('reviewer entry aborts safely when existing-player ' + name, () => {
      const f = fixture(options); f.context.LanguageMinerPlayReviewer.start();
      assert.deepEqual(f.navigations, []); assert.equal(f.context.LanguageMinerPlayReviewer.active(), false);
      f.originalUntouched();
    });
  }
  await check('reviewer entry preserves unrelated URL options and fragment after successful existing-player save', () => {
    const f = fixture(); f.context.LanguageMinerPlayReviewer.start(); assert(f.bridgeCalls.includes('save'));
    assert(f.navigations.length); const target = new URL(f.context.location.href);
    assert.equal(target.searchParams.get('reviewer'), 'demo'); assert.equal(target.searchParams.get('lang'), 'ja'); assert.equal(target.hash, '#mine');
    f.originalUntouched();
  });
  for (const [name, options] of [['returns false', { courseRetryResult: false }], ['throws', { courseRetryThrows: true }]]) {
    await check('entry does not discard pending course progress when game save succeeds but course retry ' + name, () => {
      const f = fixture(options); f.context.LanguageMinerPlayReviewer.start();
      assert.deepEqual(f.navigations, []); assert.equal(f.context.LanguageMinerPlayReviewer.active(), false);
      f.originalUntouched();
    });
  }
  await check('reviewer can start before creating any player, with no original-storage access', () => {
    const f = fixture({ profile: null, saveUndefined: true }); f.context.LanguageMinerPlayReviewer.start();
    assert(f.navigations.length); assert.equal(new URL(f.context.location.href).searchParams.get('reviewer'), 'demo');
    f.originalUnaccessed(); f.originalUntouched();
  });
  await check('demo exit removes only the reviewer URL flag and never copies grants back to normal storage', () => {
    const f = fixture({ demo: true }); f.context.LanguageMinerPlayReviewer.seed(); f.context.LanguageMinerPlayReviewer.exit();
    assert(f.navigations.length); const target = new URL(f.context.location.href);
    assert.equal(target.searchParams.has('reviewer'), false); assert.equal(target.searchParams.get('lang'), 'ja'); assert.equal(target.hash, '#mine');
    f.originalUnaccessed(); f.originalUntouched();
  });
  await check('actual Privacy toolbar navigation preserves demo mode and leaves normal-mode navigation unchanged', () => {
    const handler = runtimeSource.match(/toolbar\.querySelector\('#playPrivacy'\)\.onclick=([^;\n]+);/);
    assert(handler, 'Actual Privacy toolbar handler exists');
    for (const demo of [false, true]) {
      const f = fixture({ demo }); f.run('const privacyButton={};privacyButton.onclick=' + handler[1] + ';privacyButton.onclick();', 'actual-privacy-toolbar-handler.js');
      const target = new URL(f.context.location.href); assert.equal(target.pathname, '/assets/privacy.html');
      assert.equal(target.searchParams.get('reviewer'), demo ? 'demo' : null);
      f.originalUnaccessed(); f.originalUntouched();
    }
  });
  await check('actual storage-free Privacy/Terms navigation keeps reviewers in demo and leaves email/external links alone', () => {
    for (const file of ['privacy.html', 'terms.html']) for (const demo of [false, true]) {
      const f = fixture({ demo }); f.context.location.href = 'https://appassets.androidplatform.net/assets/' + file + (demo ? '?reviewer=demo' : '');
      const anchors = ['index.html', 'privacy.html', 'terms.html', 'mailto:languageminersupport@gmail.com', 'https://example.invalid/terms.html'].map(href => ({ href: new URL(href, f.context.location.href).href }));
      f.document.querySelectorAll = selector => selector === 'a[href]' ? anchors : [];
      const scripts = [...fs.readFileSync(path.join(root, file), 'utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
      assert(scripts.length, file + ' has the real URL preservation script');
      for (const script of scripts) f.run(script[1], file + '-inline-navigation.js');
      for (const anchor of anchors.slice(0, 3)) assert.equal(new URL(anchor.href).searchParams.get('reviewer'), demo ? 'demo' : null);
      assert.equal(anchors[3].href, 'mailto:languageminersupport@gmail.com'); assert.equal(anchors[4].href, 'https://example.invalid/terms.html');
      f.originalUnaccessed(); f.originalUntouched();
    }
  });
  await check('demo access survives disabled/expired/active native callbacks while paid tier and direct disabled purchases remain independent', () => {
    const f = fixture({ demo: true }); f.run(billingSource, 'play-billing.js');
    const api = f.context.LanguageMinerPlayBilling; api.open(); f.bridgeCalls.length = 0;
    const products = [{ id: 'lm_supporter', tier: 1, price: '$1.00', available: true }, { id: 'lm_companion_keeper', tier: 2, price: '$3.00', available: true }, { id: 'lm_settlement_founder', tier: 3, price: '$5.00', available: true }];
    for (const payload of [{ tier: 3, configured: false, expiresAt: Date.now() + 60000 }, { tier: 3, configured: 'true', expiresAt: Date.now() + 60000 }, { tier: 2, configured: true, expiresAt: Date.now() - 1 }]) {
      api.receive({ ...payload, message: 'Disposable callback', products });
      assert.equal(api.tier(), 0); assert.equal(f.context.LanguageMinerPlayAccess.tier(), 3);
    }
    api.receive({ tier: 0, configured: false, expiresAt: 0, message: 'Disabled', products });
    for (const button of f.document.panel.buttons) if (button.id !== 'playMembershipClose') button.onclick?.();
    assert.deepEqual(f.bridgeCalls, [], 'No purchase, restore, or management can run while disabled');
    api.receive({ tier: 2, configured: true, expiresAt: Date.now() + 60000, message: 'Active test callback', products });
    assert.equal(api.tier(), 0); assert.equal(f.context.LanguageMinerPlayAccess.tier(), 3);
    assert.equal(f.context.entitlement, undefined, 'Demo callbacks must not store a paid entitlement');
    assert.equal(f.document.panel.querySelectorAll('[data-play-product]').every(button => button.disabled), true);
    for (const interval of f.timers) interval();
    assert.deepEqual(f.bridgeCalls, [], 'Periodic callbacks must not call native billing in demo');
    assert.equal(api.back(), true); assert.equal(f.app.inert, false); assert.equal(api.back(), false);
    f.originalUnaccessed(); f.originalUntouched();
  });
  await check('ordinary profile and imported/saved membership fields never grant demo or paid privileges', () => {
    const f = fixture(); f.context.state.v6 = { supporterTier: 3, reviewer: true, arcadeOwned: ['memory'] };
    f.run(billingSource, 'play-billing.js');
    assert.equal(f.context.LanguageMinerPlayReviewer.active(), false); assert.equal(f.context.LanguageMinerPlayAccess.tier(), 0);
    assert.equal(f.context.LanguageMinerPlayBilling.tier(), 0); f.originalUntouched();
  });
  await check('real runtime rejects demo backup/export and import before touching native export or player records', async () => {
    const f = fixture({ demo: true }); f.run(runtimeSource, 'play-runtime.js');
    assert.throws(() => f.context.LanguageMinerPlay.backup(), /demo|review/i);
    await assert.rejects(f.context.LanguageMinerPlay.importBackup({ size: 1, text: async () => '{}' }), /demo|review/i);
    assert(!f.bridgeCalls.includes('export')); f.originalUnaccessed(); f.originalUntouched();
  });
  await check('native Back runtime dispatch closes demo tools and restores the game without exiting or touching original saves', () => {
    const f = fixture({ demo: true }); f.run(runtimeSource, 'play-runtime.js');
    f.context.LanguageMinerPlayReviewer.open(); assert.equal(f.app.inert, true);
    assert.equal(f.context.LanguageMinerPlay.back(), true); assert.equal(f.app.inert, false);
    assert.equal(f.context.LanguageMinerPlayReviewer.back(), false);
    assert.equal(f.context.LanguageMinerPlayReviewer.active(), true); assert.deepEqual(f.navigations, []);
    f.originalUnaccessed(); f.originalUntouched();
  });
  const staged = path.join(project, 'generated/base-assets');
  if (process.env.LM_REVIEWER_TEST_STAGED === '1' || path.resolve(root) === path.resolve(staged)) {
    await check('staged script order installs isolation before bootstrap, game, course, snapshots, and billing', () => {
      const html = fs.readFileSync(path.join(staged, 'index.html'), 'utf8');
      const at = file => html.indexOf('src="' + file);
      assert(at('play-reviewer.js') >= 0); assert(at('play-reviewer.js') < at('play-bootstrap.js'));
      for (const file of ['game-6460.js', 'v6.js', 'multilingual-preview.js', 'play-runtime.js', 'play-billing.js']) assert(at('play-reviewer.js') < at(file), file);
      assert(!html.includes('navigator.serviceWorker.register'));
    });
    await check('actual staged gameplay saves and safety snapshots write only to disposable demo storage', () => {
      const f = fixture({ demo: true }); f.context.LanguageMinerPlayReviewer.seed();
      f.context.activeProfileId = 'review-demo-20261015';
      f.context.state = JSON.parse(f.context.localStorage.getItem('jm_profile_review-demo-20261015'));
      Object.assign(f.context, { syncGemButtonUnlocks() {}, pendingGameSaves: new Map(),
        setGameSaveStatus() {}, scheduleCloudSave() {}, SNAPSHOT_PREFIX: 'jm_v6_snapshots_', ensureV6() {} });
      const game = fs.readFileSync(path.join(staged, 'game-6460.js'), 'utf8'), v6 = fs.readFileSync(path.join(staged, 'v6.js'), 'utf8');
      f.run(functionSource(game, 'save') + '\n' + ['snapshotKey', 'getSnapshots', 'createSnapshot'].map(name => functionSource(v6, name)).join('\n'), 'staged-save-snapshot.js');
      f.context.state.xp = 99; assert.equal(f.context.save(), true); assert.equal(f.context.createSnapshot(true), true);
      assert.equal(JSON.parse(f.context.localStorage.getItem('jm_profile_review-demo-20261015')).xp, 99);
      assert.equal(JSON.parse(f.context.localStorage.getItem('jm_v6_snapshots_review-demo-20261015'))[0].state.xp, 99);
      f.context.localStorage.clear(); f.context.sessionStorage.clear();
      f.originalUnaccessed(); f.originalUntouched();
    });
    await check('actual staged companion, settlement, and v6 access functions use effective demo access and still reject a free normal player', () => {
      const v5 = fs.readFileSync(path.join(staged, 'v5-6400.js'), 'utf8'), v6 = fs.readFileSync(path.join(staged, 'v6.js'), 'utf8');
      for (const demo of [false, true]) {
        const f = fixture({ demo }); f.context.state.v5 = { companion: 'fox', buildings: { forge: 4 } };
        f.context.COMPANIONS = [{ id: 'none' }, { id: 'fox', effects: { playerXp: .03 } }]; f.context.ensureV6 = () => {};
        f.run(functionSource(v5, 'activeCompanion') + '\n' + functionSource(v5, 'buildingLevel') + '\n' + functionSource(v6, 'supporterTier'), 'staged-effective-gates.js');
        assert.equal(f.context.activeCompanion().id, demo ? 'fox' : 'none');
        assert.equal(f.context.buildingLevel('forge'), demo ? 4 : 0); assert.equal(f.context.supporterTier(), demo ? 3 : 0);
        f.originalUnaccessed(); f.originalUntouched();
      }
    });
    await check('actual staged arcade claims all eight games in demo and rejects the same grants for normal free players', () => {
      const arcade = fs.readFileSync(path.join(staged, 'arcade-games.js'), 'utf8');
      for (const demo of [false, true]) {
        const f = fixture({ demo }); f.context.japaneseMinerSupporterTier = () => f.context.LanguageMinerPlayAccess.tier();
        f.context.state.v6.arcadeOwned = []; f.run(arcade, 'staged-arcade-games.js');
        const games = f.context.LanguageMinerArcade.games(); assert.equal(games.length, 8);
        for (const game of games) assert.equal(f.context.LanguageMinerArcade.claim(game.id), demo, game.id);
        assert.equal(f.context.LanguageMinerArcade.claim('invalid-game'), false);
        assert.equal(f.context.LanguageMinerArcade.games().filter(game => game.owned).length, demo ? 8 : 0);
        assert(f.bridgeCalls.every(call => call === 'save'), 'Only local demo saves may occur');
        f.originalUnaccessed(); f.originalUntouched();
      }
    });
    await check('full membership demo access does not expose private Tutor questions or administrator identity', () => {
      const f = fixture({ demo: true }); f.context.LanguageMinerPlayReviewer.seed();
      f.context.state = JSON.parse(f.context.localStorage.getItem('jm_profile_review-demo-20261015'));
      f.context.isDeveloperSession = false;
      f.context.questions = [{ id: 'private-lesson', curriculum: 'tutor', kind: 'tutor-vocabulary' }, { id: 'public-lesson', curriculum: 'standard' }];
      const game = fs.readFileSync(path.join(staged, 'game-6460.js'), 'utf8');
      f.run(['tutorAccessGranted', 'tutorQuestion', 'questionAllowedForSession', 'repairTutorAccessState'].map(name => functionSource(game, name)).join('\n'), 'staged-private-tutor-access.js');
      assert.equal(f.context.LanguageMinerPlayAccess.tier(), 3); assert.equal(f.context.tutorAccessGranted(), false);
      assert.equal(f.context.questionAllowedForSession(f.context.questions[0]), false);
      assert.equal(f.context.questionAllowedForSession(f.context.questions[1]), true);
      f.context.state.n5Curriculum = 'tutor'; f.context.state.active = f.context.questions[0];
      assert.equal(f.context.repairTutorAccessState(), true); assert.equal(f.context.state.n5Curriculum, 'standard');
      assert.equal(f.context.state.active, null); f.originalUnaccessed(); f.originalUntouched();
    });
  }
  const report = { checkedAt: new Date().toISOString(), passed: true, checks, testedRoot: path.resolve(root),
    sourceSha256: Object.fromEntries(['play-reviewer.js', 'play-billing.js', 'play-runtime.js'].map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')])),
    scope: 'Actual modules and staged gate functions in disposable in-memory storage/native/DOM fixtures',
    livePlayerDataTouched: false, networkCalled: false, purchasesMade: false, actualAndroidBackTested: false, realGooglePlayPurchaseTested: false };
  if (process.env.LM_REVIEWER_TEST_REPORT) fs.writeFileSync(process.env.LM_REVIEWER_TEST_REPORT, JSON.stringify(report, null, 2) + '\n');
  console.log(`PASS: ${checks.length} reviewer isolation/access regressions; no real saves or paid services touched.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
