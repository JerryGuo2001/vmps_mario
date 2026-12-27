// Run with Node and Playwright installed: node tests/task-regression.cjs
// Use a temporary browser profile and serve only project assets. No live uploads.
const assert = require('node:assert/strict');
const path = require('node:path');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const origin = 'http://vmps.test';

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    const requests = new Map();
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => { errors.push(dialog.message()); return dialog.dismiss(); });
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      const filename = decodeURIComponent(url.pathname).slice(1);
      if (url.origin !== origin || !/^(index\.html$|static\/|TexturePack\/)/.test(filename)) {
        return route.abort();
      }
      const file = path.resolve(root, filename);
      if (!file.startsWith(root + path.sep) || !existsSync(file)) return route.fulfill({ status: 404 });
      if (filename.includes('images_balanced/')) {
        requests.set(filename, (requests.get(filename) || 0) + 1);
      }
      return route.fulfill({ path: file });
    });

    await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
    const preload = await page.evaluate(async () => {
      participantData.id = 'synthetic';
      participantData.startTime = performance.now();
      document.getElementById('welcome').style.display = 'none';
      const result = await preloadMushroomCatalogAndAssets();
      return [result.loaded, result.failed, result.gameAssets.failed, window.mushroomCatalogRows.length];
    });
    assert.deepEqual(preload, [preload[3] + 1, 0, 0, preload[3]]);
    assert.equal(requests.size, preload[3]);
    console.log('Loaded all', preload[0], 'mushroom images and game assets.');

    // Keep the research trial counts. Shorten only test waiting periods.
    const results = await page.evaluate(async () => {
      const raf = window.requestAnimationFrame;
      const check = (condition, message) => { if (!condition) throw Error(message); };
      const wait = async predicate => {
        const start = performance.now();
        while (!predicate()) {
          if (performance.now() - start > 6000) throw Error('Timed out at ' + predicate);
          await new Promise(raf);
        }
      };
      const count = type => participantData.trials.filter(r => r.trial_type === type).length;
      OOO_TRIALS_TO_RUN = 100;
      Memory_debug = false;
      startExplore = () => {};
      const decode = HTMLImageElement.prototype.decode;
      let decodes = 0;
      let release;
      let delayNext = false;
      HTMLImageElement.prototype.decode = async function() {
        decodes++;
        if (delayNext) {
          delayNext = false;
          await new Promise(resolve => { release = resolve; });
        }
        return decode.call(this);
      };
      const hasPixels = surface => {
        if (!(surface instanceof HTMLCanvasElement) || !surface.dataset.src) return false;
        const pixels = surface.getContext('2d').getImageData(0, 0, surface.width, surface.height);
        return new Uint32Array(pixels.data.buffer).some(p => p !== 0);
      };
      async function runOddBlock() {
        delayNext = true;
        release = null;
        const loading = initTaskOOO();
        await wait(() => release);
        await new Promise(raf);
        handleKeyPressOOO({ key: '1' });
        check(trialStartTimeOOO === null && currentTrialOOO === 0, 'OOO clock started during preload');
        release();
        await loading;
        check(trialsOOO.length === 100, 'Shortened odd-one-out block');
        const before = decodes;
        for (let i = 0; i < 100; i++) {
          await wait(() => trialStartTimeOOO !== null);
          const images = [...document.querySelectorAll('#imageContainerOOO canvas')];
          check(images.length === 3 && images.every(hasPixels), 'Incomplete triplet');
          trialStartTimeOOO -= 500;
          handleKeyPressOOO({ key: '1' });
          const record = participantData.trials.at(-1);
          check(record.chosen_image === images[0].dataset.filename, 'Incorrect image logged');
        }
        check(decodes === before && !oooSurfaces.size, 'OOO decoded during trials or retained the block');
      }
      await runOddBlock();
      window.requestAnimationFrame = () => 0;
      practice_explore_on_off = false;
      totalQuestions = 50;
      await initGame();
      delayNext = true;
      release = null;
      check(Object.values(doorSurfaces).length === 5 && Object.values(doorSurfaces).every(hasPixels),
        'Doors missing from preload');
      await drawObstacles();
      check(roomChoiceStartTime !== null, 'No timer for displayed doors');
      const entering = enterRoomFromDoor(leftDoorType, 'left');
      await wait(() => release);
      await new Promise(resolve => setTimeout(resolve, 250));
      updateGame(performance.now());
      await enterRoomFromDoor('forest', 'right');
      check(regeneratingMushrooms && currentCanvas === 1 && !activeMushroom, 'Map playable during preload');
      check(mushroomDecisionStartTime === null && !count('explore_seen'), 'Premature exposure');
      check(document.getElementById('mushroomPreloadOverlay').style.display === 'flex', 'No map progress');
      release();
      await entering;
      check(currentCanvas === 4 && mushrooms.length === 5 && mushrooms.every(m => hasPixels(m.image)),
        'Map started with missing pixels');
      check(count('room_choice') === 1 && participantData.trials.at(-1).rt < 250, 'Loading in door RT');
      const mapDecodes = decodes;
      function hitBox() {
        const item = mushrooms[0];
        character.worldX = item.x - 10;
        character.y = item.y + BOX_H + 2;
        character.velocityY = -6;
        drawMysBox();
        handleKeyDown({ key: 'E' });
        updateGame(performance.now());
        check(activeMushroom === item && mushroomDecisionStartTime !== null, 'Missing prompt');
      }
      hitBox();
      check(count('explore_seen') === 1 && !count('explore_decision'), 'Early response accepted');
      mushroomDecisionStartTime -= 5001;
      updateGame(performance.now());
      check(participantData.trials.at(-1).decision === 'timeout', 'Timeout depends on frame rate');
      check(count('explore_decision') === 1 && !activeMushroom, 'Decision did not clear');
      updateGame(performance.now());
      hitBox();
      mushroomDecisionStartTime -= 4900;
      handleKeyDown({ key: 'Q' });
      handleKeyUp({ key: 'Q' });
      handleKeyDown({ key: 'e' });
      await new Promise(resolve => setTimeout(resolve, 150)); // next frame is after deadline
      updateGame(performance.now());
      const choice = participantData.trials.at(-1);
      check(choice.decision === 'ignore' && choice.rt < 5000, 'On-time keypress lost to a late frame');
      check(decodes === mapDecodes, 'Image decoded at box hit');
      updateGame(performance.now());
      hitBox();
      handleKeyDown({ key: 'E' });
      handleKeyUp({ key: 'E' });
      updateGame(performance.now());
      check(participantData.trials.at(-1).decision === 'eat', 'Quick eat keypress missed');
      updateGame(performance.now() + 1050);
      updateGame(performance.now() + 1100);
      check(!activeMushroom && count('explore_decision') === 3, 'Eat feedback did not finish');

      // Crossing the map boundary must also wait for every new box.
      const oldMap = mushrooms;
      delayNext = true;
      release = null;
      character.worldX = worldWidth - character.width;
      character.speed = character.max_speed;
      handleMovement_canvas4();
      await wait(() => release);
      check(regeneratingMushrooms && !activeMushroom, 'Old box accessible on map transition');
      release();
      await wait(() => mushrooms !== oldMap);
      check(mushrooms.length === 5 && mushrooms.every(m => hasPixels(m.image)), 'Incomplete replacement map');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', repeat: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'E', repeat: true }));
      check(keys.ArrowRight && !keys.e, 'Held movement or repeated decision key mishandled');
      window.dispatchEvent(new Event('blur'));
      check(!keys.ArrowRight, 'Movement stuck after tab switch');
      gameRunning = false;
      window.requestAnimationFrame = raf;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearExploreKeys);

      // Seed exploration coverage for every color so the extra pairs can be built.
      const seen = new Set();
      for (const row of window.mushroomCatalogRows) {
        const key = expTypeKeyFromRow(row);
        if (seen.has(key)) continue;
        seen.add(key);
        logExploreSeenEvent({ ...row, _expId: key }, 'synthetic');
      }
      animateChoiceIndicator = (_, done) => done();
      // Fail one assigned image twice. Preparation must stop before the first
      // trial, keep the actual pair and retry only the failed image.
      const countDecode = HTMLImageElement.prototype.decode;
      let failedPath;
      HTMLImageElement.prototype.decode = function() {
        const path = new URL(this.src).pathname;
        failedPath ??= path;
        if (path === failedPath) return Promise.reject(new Error('synthetic decode error'));
        return countDecode.call(this);
      };
      const memoryLoading = Memory_initGame();
      await wait(() => document.querySelector('#stimulusRetryOverlay button'));
      check(memory_totalQuestions === 60, 'Expected 36 base + 24 extra memory trials');
      const firstPair = memoryTrials[0];
      check(memory_currentQuestion === 0 && memory_trialStartTime === null, 'Skipped memory trial');
      handleMemoryChoice('left');
      check(!count('memory_choice'), 'Input allowed during retry');
      HTMLImageElement.prototype.decode = undefined; // fallback for older browsers
      document.querySelector('#stimulusRetryOverlay button').click();
      await memoryLoading;
      check(firstPair === memoryTrials[0] && memorySurfaces.size > 0, 'Memory assignment changed');
      HTMLImageElement.prototype.decode = countDecode;
      const memoryDecodes = decodes;
      for (let i = 0; i < 60; i++) {
        await wait(() => memory_trialStartTime != null);
        check(memory_currentQuestion === i, 'Unexpected memory index');
        for (const side of ['left', 'right']) {
          const img = document.getElementById(side + 'MushroomImg');
          check(hasPixels(img), 'Invisible ' + side + ' stimulus');
          const name = memoryTrials[i][side].imagefilename;
          check(img.dataset.src.endsWith(name), 'Wrong memory image');
        }
        memory_trialStartTime -= 500;
        Memory_selectorKeyHandler({ key: 'ArrowRight', repeat: true });
        handleMemoryChoice('left');
        check(participantData.trials.at(-1).selected_side === 'left', 'Repeated key accepted');
        handleMemoryChoice('right');
        check(count('memory_choice') === i + 1, 'Duplicate memory response');
      }
      check(memoryDecodes === decodes && !memorySurfaces.size, 'Memory decoded during trials or retained the block');
      await wait(() => document.getElementById('instr-inline')?.style.display === 'flex');
      document.getElementById('instr-inline').style.display = 'none';
      await runOddBlock();
      return {
        counts: ['odd_one_out', 'memory_choice', 'bugged_trial', 'stimulus_load_error'].map(count),
        failedPath: decodeURIComponent(failedPath).slice(1)
      };
    });
    assert.deepEqual(results.counts, [200, 60, 0, 1]);
    // Chrome may reuse its last fetched copy for the manual retry. Only the
    // deliberately failed image should need any repeat request.
    assert.deepEqual([...requests.keys()].filter(path => requests.get(path) > 1), [results.failedPath]);
    console.log('Verified pre-rendering, delayed map entry, keypress timing, 200 triplets and 60 pairs with retry.');
    // The final form must log once, even during concurrent requests. Fail the
    // second file, then retry. An acknowledged first file must not be sent again.
    const saves = await page.evaluate(async () => {
      document.getElementById('masqSurveyOverlay').remove();
      const fetchAsset = window.fetch;
      const uploads = window.testUploads = [];
      window.fetch = async (url, options) => {
        if (!String(url).startsWith(VERCEL_BASE_URL)) return fetchAsset(url, options);
        if (options.method === 'GET') return new Response('', { status: 403 });
        const file = options.body.get('file');
        uploads.push(file.name);
        const status = [503, 200, 400, 200][uploads.length - 1];
        return new Response('', { status });
      };
      let failedClosed = false;
      try { await participantHasBlockedSession('synthetic'); } catch { failedClosed = true; }
      if (!failedClosed) throw Error('An ID lookup error was treated as an unused ID');
      await startPostSurvey();
      for (let i = 0; i < 8; i++) {
        const root = document.getElementById('psPageRoot');
        root.querySelectorAll('[type=range]').forEach(slider => slider.dispatchEvent(new Event('pointerdown')));
        root.querySelector('button').click();
      }
      const demo = document.getElementById('postSurveyDemographicsForm');
      demo.elements.age.value = '35';
      demo.querySelectorAll('input[type=radio]').forEach(input => input.click());
      demo.requestSubmit();
      const form = document.getElementById('postSurveyForm');
      form.elements.enjoyment.value = '3';
      form.elements.difficulty.value = '4';
      for (const field of ['color_rank', 'room_rank']) {
        const items = form.querySelectorAll('#' + field + '_bank .rank-item');
        const slots = form.querySelectorAll('#' + field + '_slots .rank-drop');
        items.forEach((item, i) => slots[i].append(item));
      }
      form.requestSubmit();
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await finishAndSaveAllData();
      return uploads;
    });
    assert.ok(saves.length > 0);
    await page.locator('#surveySaveRetry').waitFor({ timeout: 5000 });
    assert.equal(await page.locator('#postSurveyOverlay a').count(), 0);
    await page.locator('#surveySaveRetry').click();
    await page.locator('#postSurveyOverlay a').waitFor({ timeout: 5000 });
    assert.deepEqual(await page.evaluate(() => window.testUploads), [
      'data_synthetic.csv', 'data_synthetic.csv', 'survey_synthetic.csv', 'survey_synthetic.csv'
    ]);
    assert.equal(await page.evaluate(() => participantData.trials.filter(t => t.trial_type === 'post_survey').length), 1);
    console.log('Verified ID lookup, repeated submission, transient error and partial upload recovery.');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
