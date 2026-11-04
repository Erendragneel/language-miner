'use strict';

// Serve the repository, then run this test with PLAYWRIGHT_MODULE pointing to
// Playwright when it is not installed locally. PRACTICE_TOUCH_TEST_URL may
// point to a local candidate or the live game. PRACTICE_TOUCH_REPORT_DIR sets
// the output directory, and PRACTICE_TOUCH_CASES can filter case names.
// Cloud accounts and responses are always disposable.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const base = process.env.PRACTICE_TOUCH_TEST_URL || 'http://127.0.0.1:8767/';
process.env.TUTORIAL_TEST_URL = base;
const { fixture } = require('./guided-beginner-tutorial-browser.test.cjs');

const output = path.resolve(process.env.PRACTICE_TOUCH_REPORT_DIR || 'work/practice-next-mobile-touch');
fs.mkdirSync(output, { recursive: true });
const caseFilter = process.env.PRACTICE_TOUCH_CASES ? new RegExp(process.env.PRACTICE_TOUCH_CASES) : null;

const nextSelector = '#quickMineBtn';
const navigationSelector = '.adventure-mobile';
const launcherSelector = '#patreonHeartRewardLauncher';
const androidUserAgent = 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36';
const cases = [
  { width: 360, height: 640, language: 'ja', exercise },
  { width: 320, height: 500, language: 'ja', exercise },
  { width: 360, height: 640, language: 'ko', exercise: exerciseKorean },
];
const gameState = {
  placementUnlockedThrough: 2,
  selectedStage: 0,
  stageXp: { 0: 18240 },
  hiraganaXp: 18240,
  clearedStages: [0],
  equippedGemButton: 'Sapphire',
  unlockedGemButtons: ['Sapphire'],
  hearts: 10,
  maxHearts: 10,
  hints: 4,
  shields: 3,
  soundEnabled: false,
  practiceMode: 'listening',
  v6: {
    storySeen: ['stage-0', 'stage-1', 'stage-2'],
    beginnerTutorial: { version: 2, step: 0, completed: true, exempt: false, languageSelected: true, visited: [] },
  },
};

async function tapTarget(page, selector, phase, { minimumHeight = 0, disabled = false } = {}) {
  // Reading rectangles and calling touchscreen.tap() never scrolls the page.
  // Locator.tap() would scroll first and mask the original footer overlap.
  const target = await page.evaluate(({ selector, navigationSelector }) => {
    const node = document.querySelector(selector);
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    const viewport = window.visualViewport;
    const y = rect.top + rect.height / 2;
    const points = [0.25, 0.5, 0.75].map(fraction => {
      const x = rect.left + rect.width * fraction;
      const hit = document.elementFromPoint(x, y);
      return { x, y, reachesTarget: !!hit && node.contains(hit), hit: hit?.id || hit?.closest('nav')?.className || hit?.tagName || null };
    });
    return {
      rect: rect.toJSON(),
      points,
      viewportWidth: viewport?.width ?? innerWidth,
      viewportHeight: viewport?.height ?? innerHeight,
      navigationTop: document.querySelector(navigationSelector)?.getBoundingClientRect().top,
      disabled: node.disabled,
    };
  }, { selector, navigationSelector });
  assert(target, `${phase} has ${selector}`);
  const evidence = `${phase} (${selector}): ${JSON.stringify(target)}`;
  assert.equal(target.disabled, disabled, evidence);
  assert(target.rect.height >= minimumHeight, evidence);
  assert(target.rect.left >= 0 && target.rect.right <= target.viewportWidth + 1, evidence);
  assert(target.rect.top >= 0 && target.rect.bottom <= target.viewportHeight + 1, evidence);
  assert(target.points.every(point => point.reachesTarget), evidence);
  return { ...target, center: target.points[1] };
}

async function nextTarget(page, phase, expectedArt, { disabled = false } = {}) {
  const target = await tapTarget(page, nextSelector, phase, { minimumHeight: 44, disabled });
  assert(target.center.y < target.navigationTop, `${phase} leaves the gemstone tap target above navigation`);
  assert.equal((await page.locator('#quickMineLabel').innerText()).trim(), 'Next');
  const art = await page.locator(`${nextSelector}[data-gem="Sapphire"] svg.question-gem-art`).evaluate(svg => svg.outerHTML);
  if (expectedArt) assert.equal(art, expectedArt, `${phase} retains the player's equipped blue gemstone`);
  target.art = art;
  return target;
}

async function touch(page, target) {
  await page.touchscreen.tap(target.center.x, target.center.y);
}

async function waitForAutomaticScroll(page) {
  // The game scrolls when opening a question. Measure the resulting position
  // without inserting a manual scroll before a tap.
  await page.waitForTimeout(800);
}

async function resources(page) {
  return page.evaluate(() => ({
    hearts: state.hearts,
    xp: state.xp,
    stageXp: state.stageXp,
    attempts: state.sessionAnswered || 0,
    correct: state.sessionCorrect || 0,
    questionStats: state.questionStats,
    kanaStats: state.kanaStats,
    review: state.v5?.srs,
    nuggets: totalStoneValue(),
  }));
}

async function currentQuestion(page) {
  return page.evaluate(() => {
    const question = state.active;
    return {
      id: question?.id,
      clue: japaneseSpeechText(question),
      choices: [...document.querySelectorAll('#answers>button')].map(button => button.textContent),
      answered: state.answered,
      firstAnswer: question?.practiceFirstAnswer,
    };
  });
}

async function assertUnansweredTapsKeepQuestion(page, target) {
  const before = await currentQuestion(page);
  const economy = await resources(page);
  await touch(page, target);
  await touch(page, target);
  assert.deepEqual(await currentQuestion(page), before, 'Tapping the disabled gem cannot swap the clue or shuffle the choices');
  assert.deepEqual(await resources(page), economy, 'Tapping the disabled gem cannot affect practice progress');
}

async function advance(page, target, previous) {
  const before = await resources(page);
  await page.evaluate(() => { window.practiceNextTouch = null; });
  await touch(page, target);
  await page.waitForFunction(previousId => state.active?.id && state.active.id !== previousId, previous.id);
  const question = await currentQuestion(page);
  assert(question.clue, 'The next Listening question has a playable clue');
  assert.notEqual(question.clue, previous.clue, 'Next changes the spoken clue itself, not merely a source ID or the choice order');
  assert.deepEqual(await resources(page), before, 'Advancing does not record or rescore a response');
  assert.equal(await page.evaluate(() => window.practiceNextTouch), 'touch', 'Next received a trusted touch click');
  await waitForAutomaticScroll(page);
}

async function exercise(page, label) {
  await page.waitForFunction(() => document.body.classList.contains('adventure-signed-in') && document.getElementById('quickMineBtn')?.dataset.gem === 'Sapphire');
  const build = await page.locator('meta[name="language-miner-version"]').getAttribute('content');
  assert(await page.evaluate(() => navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches));
  assert(await page.getByText('18,240/18,240 XP', { exact: true }).count(), 'Recreate the completed Hiragana mine from the report');
  await page.evaluate(() => {
    window.addEventListener('click', event => {
      if (event.isTrusted && event.target.closest('#quickMineBtn')) window.practiceNextTouch = event.pointerType;
    }, true);
  });

  const idle = await nextTarget(page, 'Idle practice');
  await touch(page, idle);
  await page.locator('#answers>button').first().waitFor();
  assert(await page.locator('.practice-listen').isVisible());
  await waitForAutomaticScroll(page);
  const afterStart = await nextTarget(page, 'Unanswered first question', idle.art, { disabled: true });
  const answerReachable = await page.evaluate(() => [...document.querySelectorAll('#answers>button')].some(button => {
    const rect = button.getBoundingClientRect();
    return !button.disabled && button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  }));
  assert(answerReachable, 'An answer remains separately touchable with the gemstone visible');
  await page.screenshot({ path: path.join(output, `${label}-after-start.png`), scale: 'css' });
  await assertUnansweredTapsKeepQuestion(page, afterStart);

  const wrongIndex = await page.evaluate(() => [...document.querySelectorAll('#answers>button')]
    .findIndex(button => button.textContent.trim() !== String(state.active.a).trim()));
  assert(wrongIndex >= 0, 'The Listening question offers an incorrect answer');
  const beforeWrong = await resources(page);
  // At the shortest viewport the player may need to scroll to an answer.
  // Never scroll Next or navigation into view, including after feedback opens.
  await page.locator('#answers>button').nth(wrongIndex).tap();
  await page.waitForFunction(() => state.active?.practiceFirstAnswer?.correct === false);
  await page.locator(launcherSelector).waitFor({ state: 'visible' });
  assert(await page.locator('#patreonHeartRewardCard').isVisible());
  assert.equal((await resources(page)).hearts, beforeWrong.hearts - 1);
  assert.equal((await resources(page)).attempts, beforeWrong.attempts + 1);
  await waitForAutomaticScroll(page);

  const afterWrong = await nextTarget(page, 'After feedback and the heart reward appear', idle.art);
  const launcher = await tapTarget(page, launcherSelector, 'Heart reward remains reachable');
  const gem = afterWrong.rect;
  const reward = launcher.rect;
  assert(reward.bottom <= gem.top || reward.top >= gem.bottom || reward.left >= gem.right || reward.right <= gem.left,
    'The heart reward and the gemstone have separate touch areas');
  await page.screenshot({ path: path.join(output, `${label}-after-wrong.png`), scale: 'css' });
  const answered = await currentQuestion(page);
  await advance(page, afterWrong, answered);
  const unanswered = await nextTarget(page, 'After continuing to the next unanswered question', idle.art, { disabled: true });
  await assertUnansweredTapsKeepQuestion(page, unanswered);

  for (const item of ['notebook', 'explore', 'progress', 'menu']) {
    await tapTarget(page, `${navigationSelector} [data-adventure="${item}"]`, 'Bottom navigation');
  }
  await touch(page, await tapTarget(page, `${navigationSelector} [data-adventure="menu"]`, 'Bottom Menu'));
  await page.locator('#gameMenuOverlay.open').waitFor();
  await touch(page, await tapTarget(page, '#closeGameMenuBtn', 'Close the game menu'));
  await page.locator('#gameMenuOverlay.open').waitFor({ state: 'hidden' });
  await nextTarget(page, 'After closing the game menu', idle.art, { disabled: true });
  // The SVG is compared in the browser cases, without copying it to reports.
  delete afterStart.art;
  delete afterWrong.art;
  return { build, gem: 'Sapphire', afterStart, afterWrong, launcher };
}

async function koreanProgress(page) {
  return page.evaluate(() => {
    const progress = LanguageMinerCourseCloud.exportCurrent().progress.ko || {};
    return {
      answered: progress.answered,
      correct: progress.correct,
      wrong: progress.wrong,
      mastery: progress.courseMastery,
      xp: progress.mineXpByMine,
    };
  });
}

async function exerciseKorean(page, label) {
  await page.waitForFunction(() => document.body.classList.contains('adventure-signed-in') && window.LanguageMinerCourseGameplay?.status().active);
  const build = await page.locator('meta[name="language-miner-version"]').getAttribute('content');
  const idle = await nextTarget(page, 'Idle Korean practice');
  await touch(page, await tapTarget(page, `${navigationSelector} [data-adventure="explore"]`, 'Open Korean Expedition Hub'));
  const panel = page.locator('#lmMinePanel0');
  const toggle = page.locator('[data-lm-mine-toggle="0"]');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.tap();
  await panel.locator('[data-practice-mode="reading"]').tap();
  await panel.locator('[data-lm-course-section="alphabet"][data-lm-course-lesson="0"]').tap();
  await page.locator('#lmCourseLessonStudy [data-lm-study-action="skip"]').tap();
  await page.locator('[data-lm-course-answer]').first().waitFor();
  await waitForAutomaticScroll(page);
  const waitingGem = await nextTarget(page, 'Unanswered Korean practice', idle.art, { disabled: true });
  const previousSymbol = await page.evaluate(() => LanguageMinerCourseGameplay.status().question?.unit?.symbol);
  assert(previousSymbol, 'The adapter presents a Korean alphabet question');
  const choices = await page.locator('[data-lm-course-answer]').allTextContents();
  const beforeAnswer = await koreanProgress(page);
  await touch(page, waitingGem);
  await touch(page, waitingGem);
  assert.equal(await page.evaluate(() => LanguageMinerCourseGameplay.status().question?.unit?.symbol), previousSymbol);
  assert.deepEqual(await page.locator('[data-lm-course-answer]').allTextContents(), choices);
  assert.deepEqual(await koreanProgress(page), beforeAnswer);

  const wrongIndex = await page.evaluate(() => [...document.querySelectorAll('[data-lm-course-answer]')]
    .findIndex(button => button.dataset.lmCourseAnswer !== LanguageMinerCourseGameplay.status().question?.answer));
  assert(wrongIndex >= 0, 'The adapter question offers an incorrect answer');
  await page.locator('[data-lm-course-answer]').nth(wrongIndex).tap();
  await page.waitForFunction(() => LanguageMinerCourseGameplay.status().question?.practiceFirstAnswer?.correct === false);
  const gem = await nextTarget(page, 'Korean practice after answering', idle.art);
  const scores = await koreanProgress(page);
  const before = await resources(page);
  await touch(page, gem);
  await page.waitForFunction(symbol => {
    const current = LanguageMinerCourseGameplay.status().question?.unit?.symbol;
    return current && current !== symbol;
  }, previousSymbol);
  assert.deepEqual(await koreanProgress(page), scores, 'The adapter does not record another answer when Next advances');
  assert.deepEqual(await resources(page), before, 'The adapter gem leaves ordinary resources intact');
  await waitForAutomaticScroll(page);
  await nextTarget(page, 'The next Korean question awaits a response', idle.art, { disabled: true });
  await page.screenshot({ path: path.join(output, `${label}-after-next.png`), scale: 'css' });
  return { build, gem: 'Sapphire' };
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: process.env.PRACTICE_TOUCH_BROWSER_CHANNEL || 'chrome' });
  const results = [];
  try {
    for (const { width, height, language, exercise } of cases) {
      const label = `${language}-${width}x${height}`;
      if (caseFilter && !caseFilter.test(label)) continue;
      const android = {
        newContext: options => browser.newContext({
          ...options,
          screen: { width, height: height + 100 },
          deviceScaleFactor: 3,
          hasTouch: true,
          isMobile: true,
          userAgent: androidUserAgent,
        }),
      };
      let test;
      try {
        const courseSettings = {
          known: 'en',
          learning: language,
          placements: { [language]: { status: 'tested' } },
          progress: { [language]: { placementUnlockedThrough: 2 } },
        };
        test = await fixture(android, { width, height, reducedMotion: 'reduce', gameState, courseSettings });
        test.page.setDefaultTimeout(15000);
        const evidence = await exercise(test.page, label);
        assert.deepEqual(test.errors, [], 'No browser runtime errors');
        results.push({ width, height, language, passed: true, ...evidence });
        console.log(`PASS ${label}: touchable Sapphire Next and question progression`);
      } catch (error) {
        results.push({ width, height, language, passed: false, error: error.stack });
        console.error(`FAIL ${label}: ${error.message}`);
        if (test) await test.page.screenshot({ path: path.join(output, `${label}-failure.png`), scale: 'css' }).catch(() => {});
      } finally {
        if (test) await test.context.close();
      }
    }
  } finally {
    await browser.close();
    const report = { base, results, passed: results.length > 0 && results.every(result => result.passed), checkedUtc: new Date().toISOString(), realAccountsAccessed: false };
    fs.writeFileSync(path.join(output, 'browser-verification.json'), `${JSON.stringify(report, null, 2)}\n`);
  }
  assert(results.length > 0 && results.every(result => result.passed), 'The mobile practice controls must be reachable at every tested viewport');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
