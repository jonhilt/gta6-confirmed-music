const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup({ manualReady = false, stubRender = true } = {}) {
  const nodes = new Map();
  const node = () => ({ dataset: {}, classList: { values: new Set(), toggle(name, on) { on ? this.values.add(name) : this.values.delete(name); } }, replaceChildren() {}, appendChild() {} });
  const context = {
    queueMicrotask, URL, console, loads: [], location: { origin: 'http://localhost:8000' },
    setInterval: () => 1, clearInterval() {}, setTimeout: (fn) => fn(),
    document: { querySelector(selector) { if (!nodes.has(selector)) nodes.set(selector, node()); return nodes.get(selector); }, createElement: node },
    data: JSON.parse(fs.readFileSync('docs/data/entries.json', 'utf8')),
  };
  context.window = { YT: { PlayerState: { ENDED: 0, PLAYING: 1 }, Player: class {
    constructor(id, options) {
      context.events = options.events;
      context.ready = () => { this.isReady = true; options.events.onReady(); };
      if (!manualReady) queueMicrotask(context.ready);
    }
    loadVideoById(video) { assert.ok(this.isReady, 'must wait for onReady'); context.loaded = video; context.loads.push(video); }
    pauseVideo() {}
  } } };
  context.nodes = nodes;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('docs/assets/app.js', 'utf8').replace(/main\(\);\s*$/, ''), context);
  vm.runInContext(`loadYouTubeApi = async () => {}; loadSpotifyApi = async () => null;${stubRender ? ' render = () => {};' : ''}`, context);
  context.state = { data: context.data, provider: 'youtube', sourcePreference: 'full', videoSource: 'full', radioMode: false };
  context.player = vm.runInContext('playerController(state)', context);
  return context;
}

test('next from a full track advances to the following catalog track, not Trailer 1', async () => {
  const c = setup();
  await c.player.playEntry('t1-love-is-a-long-road');
  await c.player.playNextVideo();
  assert.equal(c.state.playingId, 't2-thunder-island');
  assert.equal(c.state.sourcePreference, 'full');
});

test('trailer mode advances to the next distinct trailer and keeps cue tracking', async () => {
  const c = setup();
  await c.player.playEntry('t1-love-is-a-long-road');
  await c.player.setProvider('trailer');
  await c.player.playNextVideo();
  assert.equal(c.state.playingId, 't2-thunder-island');
  assert.equal(c.loaded.videoId, 'VQRLujxTm3c');
  assert.equal(vm.runInContext("entryAtTime(data, 'VQRLujxTm3c', 64).id", c), 't2-hot-together');
});

test('full-track radio visits all official YouTube tracks in catalog order and wraps once', async () => {
  const c = setup();
  const expected = c.data.entries.filter((entry) => entry.youtubeVideoId);
  assert.ok(expected.some((entry) => entry.id === 'radio-flash-fm-midnight-sun-girls-trip'));
  assert.ok(expected.some((entry) => entry.id === 'score-justice-pusher'));
  assert.ok(expected.some((entry) => entry.id === 'album-tove-lo-blood-in-your-eyes'));
  await c.player.startRadio();
  for (const entry of expected) {
    assert.equal(c.state.playingId, entry.id);
    assert.equal(c.loaded.videoId, entry.youtubeVideoId);
    assert.equal(c.state.videoSource, 'full');
    await c.player.playNextVideo();
  }
  assert.equal(c.state.playingId, expected[0].id);
});

test('trailer choice persists and Extended Look keeps its restriction overlay', async () => {
  const c = setup();
  await c.player.playEntry('t1-love-is-a-long-road');
  await c.player.setProvider('trailer');
  await c.player.playEntry('el-pop-bottles');
  assert.equal(c.state.videoSource, 'trailer');
  assert.equal(c.state.radioMode, false);
  await c.player.playNextVideo();
  assert.equal(c.state.playingId, 'album-justice-starting-from-zero');
  assert.equal(c.state.sourcePreference, 'trailer');
});

async function initialized(context) {
  for (let i = 0; i < 20 && !context.ready; i++) await Promise.resolve();
  assert.ok(context.ready, 'player was constructed');
}

test('concurrent selections wait for readiness and only load the latest track', async () => {
  const c = setup({ manualReady: true });
  const first = c.player.playEntry('t1-love-is-a-long-road');
  await initialized(c);
  const second = c.player.playEntry('t2-thunder-island');
  c.ready();
  await Promise.all([first, second]);
  assert.deepEqual(c.loads.map(v => v.videoId), ['EI0Tt3UZ5jc']);
});

test('Spotify selection invalidates a pending YouTube load', async () => {
  const c = setup({ manualReady: true });
  const pending = c.player.playEntry('ar-travis-scott');
  await initialized(c);
  await c.player.setProvider('spotify');
  c.ready();
  await pending;
  assert.equal(c.loads.length, 0);
  assert.equal(c.state.provider, 'spotify');
});

test('YouTube errors stop radio and expose a fallback instead of retrying forever', async () => {
  const c = setup();
  await c.player.playEntry('t1-love-is-a-long-road');
  c.events.onError({ data: 150 });
  await Promise.resolve();
  assert.equal(c.state.radioMode, false);
  assert.equal(c.loads.length, 1);
  assert.equal(c.state.provider, 'youtube');
  assert.match(c.nodes.get('#dock-empty').innerHTML, /Not playable here/);
  assert.match(c.nodes.get('#dock-empty').innerHTML, /Open on YouTube/);
  assert.equal(c.nodes.get('#dock-empty').hidden, false);
});

test('YouTube embed errors 100/101/150 switch to Spotify when the row has a track id', async () => {
  const c = setup();
  await c.player.playEntry('radio-the-chamber-106-6-raining-blood');
  assert.equal(c.state.provider, 'youtube');
  assert.equal(c.loaded.videoId, 'Gy3BOmvLf2w');
  for (const code of [100, 101, 150]) {
    c.state.provider = 'youtube';
    c.state.radioMode = true;
    c.events.onError({ data: code });
    await Promise.resolve();
    assert.equal(c.state.provider, 'spotify');
    assert.equal(c.state.radioMode, false);
    assert.equal(c.state.playingId, 'radio-the-chamber-106-6-raining-blood');
    assert.equal(c.nodes.get('#spotify-host').hidden, false);
    assert.equal(c.nodes.get('#dock-empty').hidden, true);
  }
  c.state.provider = 'youtube';
  c.events.onError({ data: 5 });
  await Promise.resolve();
  assert.equal(c.state.provider, 'youtube');
  assert.match(c.nodes.get('#dock-empty').innerHTML, /Not playable here/);
});

test('Play uses Spotify when a row has no YouTube id', async () => {
  const c = setup();
  await c.player.playEntry('radio-the-chamber-106-6-i');
  assert.equal(c.state.playingId, 'radio-the-chamber-106-6-i');
  assert.equal(c.state.provider, 'spotify');
  assert.equal(c.state.radioMode, false);
  assert.equal(c.loads.length, 0);
  assert.equal(c.nodes.get('#spotify-host').hidden, false);
});

test('visualiser only animates during YouTube playback and stops on pause or error', async () => {
  const c = setup();
  await c.player.playEntry('t1-love-is-a-long-road');
  const graphic = c.nodes.get('.hero-graphic');
  assert.equal(graphic.classList.values.has('is-playing'), false);
  c.events.onStateChange({ data: 1 });
  assert.equal(graphic.classList.values.has('is-playing'), true);
  c.events.onStateChange({ data: 2 });
  assert.equal(graphic.classList.values.has('is-playing'), false);
  c.events.onStateChange({ data: 1 });
  c.events.onError({ data: 150 });
  assert.equal(graphic.classList.values.has('is-playing'), false);
});

test('visualiser follows Spotify playback and ignores events after switching away', async () => {
  const c = setup();
  c.spotifyEvents = {};
  vm.runInContext('loadSpotifyApi = async () => ({ createController(mount, options, callback) { callback({ destroy() {}, addListener(name, fn) { spotifyEvents[name] = fn; } }); } });', c);
  await c.player.playEntry('ar-travis-scott');
  await c.player.setProvider('spotify');
  const graphic = c.nodes.get('.hero-graphic');
  assert.equal(graphic.classList.values.has('is-playing'), false);
  c.spotifyEvents.playback_update({ data: { isPaused: false, isBuffering: false } });
  assert.equal(graphic.classList.values.has('is-playing'), true);
  c.spotifyEvents.playback_update({ data: { isPaused: true, isBuffering: false } });
  assert.equal(graphic.classList.values.has('is-playing'), false);
  await c.player.setProvider('full');
  c.spotifyEvents.playback_update({ data: { isPaused: false, isBuffering: false } });
  assert.equal(graphic.classList.values.has('is-playing'), false);
});

test('radio rows share station sources and play official Spotify or YouTube ids', () => {
  const c = setup();
  const radio = c.data.entries.filter((e) => String(e.appearanceKey).startsWith('radio_'));
  assert.equal(radio.length, 18);
  assert.equal(radio.every((e) => e.previewSource === 'spotify' && e.spotifyTrackId), true);
  const gye = radio.find((e) => e.id === 'radio-afrobank-fm-gye-wani');
  assert.equal(gye.youtubeVideoId, undefined);
  const sabbath = radio.find((e) => e.id === 'radio-the-chamber-106-6-i');
  assert.equal(sabbath.youtubeVideoId, undefined);
  assert.equal(sabbath.spotifyTrackId, '7CAuk3iMezAKo58pvwBGQC');
  const slayer = radio.find((e) => e.id === 'radio-the-chamber-106-6-raining-blood');
  assert.equal(slayer.youtubeVideoId, 'Gy3BOmvLf2w');
  assert.match(gye.appleMusicUrl, /music\.apple\.com\/us\//);
  const midnight = radio.find((e) => e.id === 'radio-flash-fm-midnight-sun-girls-trip');
  assert.equal(midnight.spotifyTrackId, '2FHGYrQEmuWGX24QoQtQ13');
  assert.equal(midnight.youtubeVideoId, 'BkGaKI7zwmg');
  const html = vm.runInContext(`(() => {
    const entry = data.entries.find(e => e.id === 'radio-cocoteo-fm-eoo');
    state.expandedId = entry.id;
    return renderRow(entry, 1, state);
  })()`, c);
  assert.match(html, /id="radio-cocoteo-fm-eoo"/);
  assert.match(html, /Cocoteo FM · Radio preview · 8 Oct 2026/);
  assert.match(html, /Shared station sources/);
  assert.match(html, /Official publisher station page/);
  assert.match(html, /row-action--play/);
  assert.match(html, /Sources/);
  const midnightHtml = vm.runInContext(`(() => {
    const entry = data.entries.find(e => e.id === 'radio-flash-fm-midnight-sun-girls-trip');
    state.expandedId = entry.id;
    return renderRow(entry, 1, state);
  })()`, c);
  assert.match(midnightHtml, /id="radio-flash-fm-midnight-sun-girls-trip"/);
  assert.match(midnightHtml, /row-action--play/);
  assert.match(midnightHtml, /Official streaming page for this track/);
});

test('catalog hash opens the matching row and leaves #radio for the player', () => {
  const c = setup();
  c.location.hash = '#radio-flash-fm-midnight-sun-girls-trip';
  const result = vm.runInContext('applyCatalogHash(data, state)', c);
  assert.equal(c.state.expandedId, 'radio-flash-fm-midnight-sun-girls-trip');
  assert.equal(c.state.anchorId, 'radio-flash-fm-midnight-sun-girls-trip');
  assert.equal(result.scrollTo, 'radio-flash-fm-midnight-sun-girls-trip');
  assert.equal(result.startRadio, false);
  c.location.hash = '#radio';
  const radio = vm.runInContext('applyCatalogHash(data, state)', c);
  assert.equal(radio.startRadio, true);
  assert.equal(c.state.anchorId, null);
});

test('Rockstar album singles replace leak rows, alias old hashes, and hide the empty unconfirmed section', async () => {
  const c = setup({ stubRender: false });
  const leaks = c.data.entries.filter((e) => e.tier === 'unconfirmed_leak');
  assert.equal(leaks.length, 0);
  assert.equal(c.data.entries.length, 105);
  assert.equal(c.data.entries.filter((e) => e.tier !== 'unconfirmed_leak').length, 105);
  const catalog = JSON.stringify(c.data);
  assert.equal(catalog.includes('ItsNotDistinct'), false);
  assert.equal(catalog.includes('2107998030536527892'), false);
  assert.equal(catalog.includes('leak-fuerza-regida-suzuki'), false);
  assert.equal(catalog.includes('leak-cardi-b-track-19'), false);
  const suzuki = c.data.entries.find((e) => e.id === 'ar-fuerza-regida-suzuki');
  const cardi = c.data.entries.find((e) => e.id === 'ar-cardi-b-dont-chart');
  assert.equal(suzuki.track, 'Suzuki');
  assert.equal(suzuki.artists[0], 'Fuerza Regida');
  assert.equal(suzuki.appearanceKey, 'the_album');
  assert.equal(suzuki.tier, 'official_promo');
  assert.equal(suzuki.spotifyTrackId, '6VDw2mGBIa4csypjOhS6JT');
  assert.equal(suzuki.youtubeVideoId, 'wROPn_SFE5s');
  assert.equal(suzuki.appleMusicUrl, 'https://music.apple.com/gb/album/suzuki-from-gtavi-the-album-single/6820156381');
  assert.equal(cardi.track, "Don't Chart");
  assert.equal(cardi.track.includes('\u2019'), false);
  assert.equal(cardi.spotifyTrackId, '4NaBitL0J4PBSODIL1sUg7');
  assert.equal(cardi.youtubeVideoId, '0BxQ6hi3lXY');
  assert.equal(cardi.appleMusicUrl, 'https://music.apple.com/us/album/dont-chart/6812476961?i=6812477308');
  assert.equal(vm.runInContext("canPlay(data.entries.find(e => e.id === 'ar-fuerza-regida-suzuki'), data)", c), true);
  assert.equal(vm.runInContext("canPlay(data.entries.find(e => e.id === 'ar-cardi-b-dont-chart'), data)", c), true);
  const html = vm.runInContext(`(() => {
    state.tier = 'all';
    state.query = '';
    render(data, state);
    return document.querySelector('#catalog').innerHTML;
  })()`, c);
  assert.doesNotMatch(html, /id="tier-unconfirmed_leak"/);
  assert.doesNotMatch(html, /Not released/);
  assert.doesNotMatch(html, /row-badge--unconfirmed/);
  assert.match(html, /id="ar-fuerza-regida-suzuki"/);
  assert.match(html, /id="ar-cardi-b-dont-chart"/);
  assert.match(html, /row-action--play/);
  assert.doesNotMatch(html, /ItsNotDistinct/);
  assert.equal(c.nodes.get('.tier-key--leak').hidden, true);
  assert.match(c.nodes.get('#hero-kicker').textContent, /105 entries/);
  c.location.hash = '#leak-fuerza-regida-suzuki';
  const suzukiHash = vm.runInContext('applyCatalogHash(data, state)', c);
  assert.equal(suzukiHash.scrollTo, 'ar-fuerza-regida-suzuki');
  assert.equal(c.state.expandedId, 'ar-fuerza-regida-suzuki');
  c.location.hash = '#leak-cardi-b-track-19';
  const cardiHash = vm.runInContext('applyCatalogHash(data, state)', c);
  assert.equal(cardiHash.scrollTo, 'ar-cardi-b-dont-chart');
  await c.player.playEntry('ar-fuerza-regida-suzuki');
  assert.equal(c.state.playingId, 'ar-fuerza-regida-suzuki');
  assert.equal(c.state.provider, 'youtube');
  await c.player.playEntry('ar-cardi-b-dont-chart');
  assert.equal(c.state.playingId, 'ar-cardi-b-dont-chart');
  assert.equal(c.state.provider, 'youtube');
});

test('album grouping preserves evidence labels in the row and source panel', () => {
  const c = setup();
  const html = vm.runInContext(`(() => {
    const entry = data.entries.find(e => e.id === 'ar-travis-scott');
    state.expandedId = entry.id;
    return renderRow(entry, 22, state);
  })()`, c);
  assert.match(html, /class="row-evidence">Official promo</);
  assert.match(html, /The source \/ Official promo/);
  assert.equal(vm.runInContext("catalogSection(data.entries.find(e => e.id === 'ar-travis-scott'))", c), 'the_album');
});

test('catalog rows link to Radio and never render Rockstar embed iframes', () => {
  const c = setup({ stubRender: false });
  const html = vm.runInContext(`(() => {
    state.tier = 'all';
    state.query = '';
    render(data, state);
    return document.querySelector('#catalog').innerHTML;
  })()`, c);
  assert.match(html, /id="radio-flash-fm-midnight-sun-girls-trip"/);
  assert.match(html, /Hear it on Flash FM/);
  assert.match(html, /href="radio\/#flash-fm"/);
  assert.doesNotMatch(html, /rockstargames\.com\/VI\/music\/embed/);
  assert.doesNotMatch(html, /<iframe/);
  assert.doesNotMatch(html, /data-action="load-station-embed"/);
  assert.doesNotMatch(html, /Official station preview/);
  assert.doesNotMatch(html, /\u2014/);
});

test('Radio view click-to-load Rockstar simple embeds and lists preview cues', () => {
  const c = setup({ stubRender: false });
  const html = vm.runInContext(`(() => {
    state.loadedStationEmbed = null;
    renderRadio(data, state);
    return document.querySelector('#radio-stations').innerHTML;
  })()`, c);
  assert.match(html, /id="flash-fm"/);
  assert.match(html, /Official station preview/);
  assert.match(html, /Hosted by Robyn and Alex/);
  assert.match(html, /Flash FM on Rockstar/);
  assert.match(html, /https:\/\/www\.rockstargames\.com\/VI\/music\/flash-fm/);
  assert.match(html, /at 0:10 in the preview/);
  assert.match(html, /data-action="load-station-embed"/);
  assert.doesNotMatch(html, /<iframe/);
  assert.doesNotMatch(html, /yt-host|spotify-host|player-dock/);
  const loaded = vm.runInContext(`(() => {
    state.loadedStationEmbed = 'radio_flash_fm';
    renderRadio(data, state);
    return document.querySelector('#radio-stations').innerHTML;
  })()`, c);
  assert.match(loaded, /src="https:\/\/www\.rockstargames\.com\/VI\/music\/embed\/flash-fm\/simple"/);
  assert.match(loaded, /allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"/);
  assert.equal((loaded.match(/<iframe/g) || []).length, 1);
  assert.doesNotMatch(loaded, /rockstargames\.com\/VI\/music\/embed\/cocoteo-fm\/simple/);
  assert.doesNotMatch(loaded, /\u2014/);
});

test('radio and leak copy keeps official ids without em dashes or leak audio links', () => {
  const c = setup();
  const radio = c.data.entries.filter((e) => String(e.appearanceKey).startsWith('radio_'));
  const leaks = c.data.entries.filter((e) => e.tier === 'unconfirmed_leak');
  const singles = c.data.entries.filter((e) => ['ar-fuerza-regida-suzuki', 'ar-cardi-b-dont-chart', 'album-tove-lo-blood-in-your-eyes'].includes(e.id));
  const stations = Object.values(c.data.stations);
  for (const entry of [...radio, ...leaks, ...singles]) {
    assert.equal(`${entry.note || ''}${entry.previewSource || ''}`.includes('\u2014'), false);
    for (const source of entry.sources || []) {
      assert.equal(`${source.label}${source.url}`.includes('\u2014'), false);
      assert.equal(/itsnotdistinct/i.test(source.url), false);
    }
  }
  for (const station of stations) {
    assert.equal(`${station.embedUrl}${station.previewPage}`.includes('\u2014'), false);
    assert.match(station.embedUrl, /^https:\/\/www\.rockstargames\.com\/VI\/music\/embed\/[a-z0-9-]+\/simple$/);
  }
  const copy = vm.runInContext('stationEmbedFrame(data.stations.radio_flash_fm, "radio_flash_fm", state)', c);
  assert.equal(copy.includes('\u2014'), false);
  assert.match(copy, /Load official player/);
  assert.match(copy, /Official station preview/);
});

test('catalog sections are Trailers, Original Score, The Album, Radio, Rockstar-named, Artist-reported', () => {
  const c = setup({ stubRender: false });
  const html = vm.runInContext(`(() => {
    state.tier = 'all';
    state.query = '';
    render(data, state);
    return document.querySelector('#catalog').innerHTML;
  })()`, c);
  const order = [...html.matchAll(/id="tier-([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(order, ['official_promo', 'score', 'the_album', 'radio', 'rockstar_named', 'artist_reported']);
  assert.match(html, /id="tier-radio"/);
  assert.match(html, /id="tier-score"/);
  assert.match(html, /<h2 class="tier-header-name">Trailers<\/h2>/);
  assert.match(html, /<h2 class="tier-header-name">Original Score<\/h2>/);
  assert.match(html, /<h2 class="tier-header-name">Radio<\/h2>/);
  assert.match(html, /Music heard in Rockstar trailers and the Extended Look/);
  const trailers = html.split('id="tier-score"')[0];
  assert.match(trailers, /id="tier-official_promo"/);
  assert.match(trailers, /id="t3-flower-in-a-hurricane"/);
  assert.doesNotMatch(trailers, /id="score-justice-pusher"/);
  assert.doesNotMatch(trailers, /radio station/);
  const score = html.split('id="tier-the_album"')[0].split('id="tier-score"')[1];
  assert.match(score, /id="score-justice-pusher"/);
  assert.doesNotMatch(score, /id="t3-flower-in-a-hurricane"/);
  assert.equal(html.includes('\u2014'), false);
  assert.equal(vm.runInContext("catalogSection(data.entries.find(e => e.id === 'radio-flash-fm-good-ones'))", c), 'radio');
  assert.equal(vm.runInContext("catalogSection(data.entries.find(e => e.id === 't3-flower-in-a-hurricane'))", c), 'official_promo');
  assert.equal(vm.runInContext("catalogSection(data.entries.find(e => e.id === 'score-justice-pusher'))", c), 'score');
  c.location.hash = '#tier-radio';
  const hash = vm.runInContext('applyCatalogHash(data, state)', c);
  assert.equal(hash.startRadio, false);
  assert.equal(c.state.anchorId, null);
  c.location.hash = '#tier-score';
  const scoreHash = vm.runInContext('applyCatalogHash(data, state)', c);
  assert.equal(scoreHash.startRadio, false);
  assert.equal(c.state.anchorId, null);
});

function catalogSectionChunk(html, sectionId, nextSectionId) {
  return html.split(`id="${sectionId}"`)[1].split(`id="${nextSectionId}"`)[0];
}

function catalogRowIds(html) {
  return [...html.matchAll(/<article class="index-row[^"]*" id="([^"]+)"/g)].map((match) => match[1]);
}

function catalogRowNums(html) {
  return [...html.matchAll(/<span class="row-num">(\d+)<\/span>/g)].map((match) => match[1]);
}

test('Trailers list oldest videos first, keeps cue order, and numbers rows to match', () => {
  const c = setup({ stubRender: false });
  const html = vm.runInContext(`(() => {
    state.tier = 'all';
    state.query = '';
    render(data, state);
    return document.querySelector('#catalog').innerHTML;
  })()`, c);
  const trailers = catalogSectionChunk(html, 'tier-official_promo', 'tier-score');
  const trailerIds = catalogRowIds(trailers);
  assert.deepEqual(trailerIds, [
    't1-love-is-a-long-road',
    't2-thunder-island',
    't2-child-support',
    't2-everybody-have-fun-tonight',
    't2-talkin-to-myself-again',
    't2-hot-together',
    'el-pop-bottles',
    'el-pound-town',
    'el-skrilla',
    'el-let-your-love-flow',
    'el-love-bites',
    'el-people-are-people',
    'el-but-i-think-its-a-dream',
    'el-cars-and-girls',
    'el-off-the-grid',
    'el-devil-woman',
    'el-se-me-nota',
    'el-against-all-odds',
    'el-mine-o-mine',
    'el-inner-light',
    't3-flower-in-a-hurricane',
  ]);
  assert.deepEqual(catalogRowNums(trailers), trailerIds.map((_, index) => String(index + 1).padStart(2, '0')));
  assert.equal(trailerIds[0], 't1-love-is-a-long-road');
  assert.equal(trailerIds.at(-1), 't3-flower-in-a-hurricane');
  assert.deepEqual(catalogRowIds(catalogSectionChunk(html, 'tier-score', 'tier-the_album')), ['score-justice-pusher']);
  assert.equal(catalogRowIds(catalogSectionChunk(html, 'tier-the_album', 'tier-radio'))[0], 'album-gta-vi-the-album');
  assert.equal(catalogRowIds(catalogSectionChunk(html, 'tier-radio', 'tier-rockstar_named'))[0], 'radio-cocoteo-fm-eoo');
  assert.deepEqual(catalogRowIds(catalogSectionChunk(html, 'tier-rockstar_named', 'tier-artist_reported')), ['rs-real-dimez']);

  c.data.officialVideos.trailer4 = {
    label: 'Rockstar Trailer 4',
    url: 'https://www.youtube.com/watch?v=abcdefghijk',
    released: '2026-11-01',
  };
  c.data.entries.unshift({
    id: 't4-future-cue',
    artists: ['Future Cue'],
    track: 'Future Cue',
    tier: 'official_promo',
    appearance: 'Trailer 4 (1 Nov 2026)',
    appearanceKey: 'trailer4',
    cueSeconds: 12,
    sources: [],
  });
  const withFuture = vm.runInContext(`(() => {
    state.tier = 'all';
    state.query = '';
    render(data, state);
    return document.querySelector('#catalog').innerHTML;
  })()`, c);
  const futureIds = catalogRowIds(catalogSectionChunk(withFuture, 'tier-official_promo', 'tier-score'));
  assert.equal(futureIds[0], 't1-love-is-a-long-road');
  assert.equal(futureIds.at(-2), 't3-flower-in-a-hurricane');
  assert.equal(futureIds.at(-1), 't4-future-cue');
  c.location.hash = '#t3-flower-in-a-hurricane';
  const hash = vm.runInContext('applyCatalogHash(data, state)', c);
  assert.equal(hash.scrollTo, 't3-flower-in-a-hurricane');
  assert.equal(c.state.anchorId, 't3-flower-in-a-hurricane');
});

test('Justice Pusher Original Score row plays the official YouTube video and keeps aggregator copy off the catalog', async () => {
  const c = setup({ stubRender: false });
  const entry = c.data.entries.find((e) => e.id === 'score-justice-pusher');
  assert.ok(entry);
  assert.equal(entry.tier, 'official_promo');
  assert.equal(entry.appearanceKey, 'original_score');
  assert.deepEqual(entry.artists, ['Justice', 'Gesaffelstein']);
  assert.equal(entry.year, 2026);
  assert.equal(entry.track, 'Pusher (feat. Gesaffelstein) [From GTAVI: Original Score]');
  assert.equal(entry.spotifyTrackId, '6pxjskMHpE4QBmxoOX6O5H');
  assert.equal(entry.youtubeVideoId, 'Ip_Kc3EQiOI');
  assert.equal(entry.appleMusicUrl, 'https://music.apple.com/nz/album/pusher-from-gtavi-original-score/6826181370?i=6826181374');
  assert.deepEqual(entry.sources.map((source) => source.url), [
    'https://x.com/RockstarGames/status/2115790782711930978',
    'https://www.rockstargames.com/VI/music',
    'https://justice.lnk.to/gtaoriginalscore',
    'https://open.spotify.com/track/6pxjskMHpE4QBmxoOX6O5H',
    'https://www.youtube.com/watch?v=Ip_Kc3EQiOI',
    'https://music.apple.com/nz/album/pusher-from-gtavi-original-score/6826181370?i=6826181374',
  ]);
  assert.equal(entry.sources.filter((source) => /open\.spotify\.com/.test(source.url)).length, 1);
  assert.equal(entry.sources.some((source) => source.url.includes('6T1v6phBadT4WrAHWaybkZ')), false);
  const albumSource = entry.sources.find((source) => source.url === 'https://justice.lnk.to/gtaoriginalscore');
  assert.match(albumSource.label, /Grand Theft Auto VI: Original Score/);
  assert.match(albumSource.label, /30 tracks plus digital bonus tracks/);
  assert.match(albumSource.label, /11 Dec 2026/);
  const catalog = JSON.stringify(c.data);
  assert.equal(/gry-online/i.test(catalog), false);
  assert.equal(/50-track/i.test(catalog), false);
  assert.equal(/50 tracks/i.test(catalog), false);
  assert.equal(`${entry.note}${entry.appearance}${entry.sources.map((source) => source.label).join('')}`.includes('\u2014'), false);
  assert.equal(entry.note, 'Not heard in a trailer. Rockstar announced it as an Original Score single on 29 Oct 2026 and lists it on the official GTA VI music page.');
  assert.match(entry.appearance, /GTA VI: Original Score/);
  assert.match(entry.appearance, /28 Oct 2026 in NZ/);
  assert.match(entry.appearance, /29 Oct elsewhere/);
  assert.equal(vm.runInContext("canPlay(data.entries.find(e => e.id === 'score-justice-pusher'), data)", c), true);
  const html = vm.runInContext(`(() => {
    const entry = data.entries.find(e => e.id === 'score-justice-pusher');
    state.expandedId = entry.id;
    return renderRow(entry, 1, state);
  })()`, c);
  assert.match(html, /id="score-justice-pusher"/);
  assert.match(html, /row-action--play/);
  assert.match(html, /<span class="row-action-label">Play<\/span>/);
  assert.doesNotMatch(html, /Play audio/);
  assert.match(html, /GTA VI: Original Score, 28 Oct 2026 NZ \/ 29 Oct elsewhere/);
  assert.match(html, /Official publisher announcement/);
  assert.match(html, /Official publisher music page/);
  assert.match(html, /Official smart link for the Original Score album/);
  assert.match(html, /Official streaming page for this track/);
  assert.match(html, /Official video for this track/);
  assert.doesNotMatch(html, /Official publisher station page/);
  assert.doesNotMatch(html, /gry-online/i);
  assert.doesNotMatch(html, /6T1v6phBadT4WrAHWaybkZ/);
  await c.player.playEntry('score-justice-pusher');
  assert.equal(c.state.playingId, 'score-justice-pusher');
  assert.equal(c.state.provider, 'youtube');
  assert.equal(c.state.videoSource, 'full');
  assert.equal(c.loaded.videoId, 'Ip_Kc3EQiOI');
  c.location.hash = '#score-justice-pusher';
  const hash = vm.runInContext('applyCatalogHash(data, state)', c);
  assert.equal(hash.scrollTo, 'score-justice-pusher');
  assert.equal(c.state.expandedId, 'score-justice-pusher');
});

test('Launch Trailer cue label has no em dash or middle dot, and no unverified cue', () => {
  const c = setup();
  const entry = c.data.entries.find((e) => e.id === 't3-flower-in-a-hurricane');
  assert.ok(entry);
  assert.equal(entry.appearanceKey, 'trailer3');
  assert.equal(entry.cueSeconds, undefined);
  assert.equal(c.data.officialVideos.trailer3.url, 'https://www.youtube.com/watch?v=rz1B4B2yBZY');
  assert.equal(c.data.officialVideos.trailer3.url.includes('icy-lhqJhMQ'), false);
  const line = vm.runInContext("formatCueLine(data.entries.find(e => e.id === 't3-flower-in-a-hurricane'), data)", c);
  assert.equal(line, 'Launch Trailer, 15 Oct 2026');
  assert.equal(line.includes('\u2014'), false);
  assert.equal(line.includes('\u00b7'), false);
  const html = vm.runInContext(`(() => {
    const entry = data.entries.find(e => e.id === 't3-flower-in-a-hurricane');
    return renderRow(entry, 1, state);
  })()`, c);
  assert.match(html, /Launch Trailer, 15 Oct 2026/);
  assert.match(html, /Also on The Album/);
  assert.doesNotMatch(html, /icy-lhqJhMQ/);
});

test('Tove Lo Blood In Your Eyes is an Album official promo single with Atlantic YouTube Play, not a trailer', async () => {
  const c = setup({ stubRender: false });
  const entry = c.data.entries.find((e) => e.id === 'album-tove-lo-blood-in-your-eyes');
  const flower = c.data.entries.find((e) => e.id === 't3-flower-in-a-hurricane');
  assert.ok(entry);
  assert.ok(flower);
  assert.equal(c.data.updated, '2026-12-04');
  assert.deepEqual(Object.keys(c.data.officialVideos), ['trailer1', 'trailer2', 'extendedLook', 'trailer3']);
  assert.equal(JSON.stringify(c.data.officialVideos).includes('_yl5ELcmugI'), false);
  assert.equal(JSON.stringify(c.data.officialVideos).includes('TIPlpDAsfWo'), false);
  assert.equal(JSON.stringify(c.data).includes('0lI_KzhfIBk'), false);
  assert.equal(JSON.stringify(c.data).includes('TIPlpDAsfWo'), false);
  assert.equal(/gry-online/i.test(JSON.stringify(c.data)), false);
  assert.equal(/itsnotdistinct/i.test(JSON.stringify(c.data)), false);
  assert.equal(entry.tier, 'official_promo');
  assert.equal(entry.appearanceKey, 'the_album');
  assert.deepEqual(entry.artists, ['Tove Lo']);
  assert.equal(entry.track, 'Blood In Your Eyes');
  assert.equal(entry.year, 2026);
  assert.equal(entry.cueSeconds, undefined);
  assert.equal(entry.spotifyTrackId, '4h3tY2zV4easaHEAbHVmgj');
  assert.equal(entry.youtubeVideoId, 'UqdOZmMQfSk');
  assert.equal(entry.appleMusicUrl, 'https://music.apple.com/us/album/blood-in-your-eyes-from-gtavi-the-album/6831700338?i=6831700450');
  assert.match(entry.appearance, /track 22/);
  assert.equal(entry.appearance, "GTA VI: The Album, track 22 (single, released 10 Nov 2026). Featured in Rockstar's Pre-Load Now video.");
  assert.equal(entry.note, 'Rockstar announced Blood In Your Eyes as a GTA VI: The Album single on X on 10 Nov 2026 and says it is featured in the Pre-Load Now video. It is listed under The Album on the official GTA VI music page. Official Atlantic video and Spotify track.');
  assert.deepEqual(entry.sources.map((source) => source.url), [
    'https://x.com/RockstarGames/status/2120172512105357644',
    'https://www.rockstargames.com/VI/music',
    'https://www.youtube.com/watch?v=_yl5ELcmugI',
    'https://gtavi-thealbum.lnk.to/bloodinyoureyes',
    'https://www.youtube.com/watch?v=UqdOZmMQfSk',
    'https://open.spotify.com/track/4h3tY2zV4easaHEAbHVmgj',
    'https://music.apple.com/us/album/blood-in-your-eyes-from-gtavi-the-album/6831700338?i=6831700450',
  ]);
  assert.equal(`${entry.note}${entry.appearance}${entry.sources.map((source) => `${source.label}${source.url}`).join('')}`.includes('\u2014'), false);
  assert.equal(c.data.artists['Tove Lo'], undefined);
  assert.equal(flower.appearanceKey, 'trailer3');
  assert.equal(vm.runInContext("catalogSection(data.entries.find(e => e.id === 'album-tove-lo-blood-in-your-eyes'))", c), 'the_album');
  assert.equal(vm.runInContext("catalogSection(data.entries.find(e => e.id === 't3-flower-in-a-hurricane'))", c), 'official_promo');
  assert.equal(vm.runInContext("canPlay(data.entries.find(e => e.id === 'album-tove-lo-blood-in-your-eyes'), data)", c), true);
  const html = vm.runInContext(`(() => {
    state.tier = 'all';
    state.query = '';
    render(data, state);
    return document.querySelector('#catalog').innerHTML;
  })()`, c);
  const trailers = catalogSectionChunk(html, 'tier-official_promo', 'tier-score');
  const album = catalogSectionChunk(html, 'tier-the_album', 'tier-radio');
  assert.match(album, /id="album-tove-lo-blood-in-your-eyes"/);
  assert.doesNotMatch(trailers, /id="album-tove-lo-blood-in-your-eyes"/);
  assert.match(trailers, /id="t3-flower-in-a-hurricane"/);
  assert.doesNotMatch(album, /id="t3-flower-in-a-hurricane"/);
  const row = vm.runInContext(`(() => {
    const entry = data.entries.find(e => e.id === 'album-tove-lo-blood-in-your-eyes');
    state.expandedId = entry.id;
    return renderRow(entry, 1, state);
  })()`, c);
  assert.match(row, /row-action--play/);
  assert.match(row, /<span class="row-action-label">Play<\/span>/);
  assert.doesNotMatch(row, /Play audio/);
  assert.match(row, /Official publisher announcement/);
  assert.match(row, /Official publisher music page/);
  assert.match(row, /Official publisher video/);
  assert.match(row, /Official smart link for this album track/);
  assert.match(row, /Official label video for this album track/);
  assert.match(row, /Official streaming page for this album track/);
  assert.doesNotMatch(row, /\u2014/);
  await c.player.playEntry('album-tove-lo-blood-in-your-eyes');
  assert.equal(c.state.playingId, 'album-tove-lo-blood-in-your-eyes');
  assert.equal(c.state.provider, 'youtube');
  assert.equal(c.state.videoSource, 'full');
  assert.equal(c.loaded.videoId, 'UqdOZmMQfSk');
});

const THE_ALBUM_SECTION_ORDER = [
  'album-gta-vi-the-album',
  'album-justice-starting-from-zero',
  'ar-yung-lean',
  'album-playboi-carti-ahh-yea',
  'ar-travis-scott',
  'ar-ca7riel-paco-amoroso',
  'album-dua-lipa-go-easy',
  'ar-morgan-wallen',
  'album-jhayco-x',
  'ar-fuerza-regida-suzuki',
  'ar-rauw-alejandro',
  'album-a-boogie-wit-da-hoodie-dance-with-me',
  'album-burna-boy-bigger',
  'album-gunna-count-up',
  'ar-kodak-black',
  'album-young-thug-wakin-up-flex',
  'album-tee-grizzley-ikyfl',
  'ar-don-toliver',
  'ar-cardi-b-dont-chart',
  'album-jt-gma',
  'album-jennie-power-trip',
  'album-tove-lo-blood-in-your-eyes',
  'album-zara-larsson-fast-emotion',
  'album-camila-cabello-sweet-like-candy',
  'album-fcukers-only-one',
  'album-arca-sandunguea',
  'album-rina-sawayama-trdwfe',
  'album-rose-gray-all-again',
  'album-lana-del-rey-crazy-for-you',
  'album-kali-uchis-largate',
  'album-omar-apollo-no-me-busques',
  'ar-keith-richards',
  'album-jesse-johnson-stone-kold-krazy-luuv',
  'album-stanley-clarke-overtown-lights',
  'album-travis-scott-burn-this-shit-down',
  'album-slayyyter-internet-star',
  'album-the-dare-interesting',
  'album-anitta-touch-go',
  'album-offset-i-just-came-to-pop-it',
  'album-hxg-rckstrliving',
  'album-21-savage-cookin',
  'album-pooh-shiesty-got-dat',
  'album-young-nudy-don-da-da',
  'album-sofaygo-cashout',
  'album-real-dimez-cooties',
  'album-latto-50-bands',
  'album-kodak-black-tet-kale-bobis',
  'album-denzel-curry-fla-flow',
  'album-neil-frances-you-move-me',
  'album-chris-stassy-dont-play-around',
  'album-health-nightmare',
  'album-power-trip-mutual-death-warrant',
  'album-overmono-granforma',
  'album-overmono-windsor-drop',
  'album-overmono-eighty-eight-comet',
  'album-overmono-banshee',
  'album-overmono-welcome-to-leonida',
  'album-100-gecs-sensimilla',
  'album-favored-nations-there-is-only-us',
  'album-alex-frankel-playa-rosa',
  'album-joe-armon-jones-hotel-alphonso',
];

test('The Album section follows track order, keeps Flower under Trailers, and splits Deluxe Edition', () => {
  const c = setup({ stubRender: false });
  const html = vm.runInContext(`(() => {
    state.tier = 'all';
    state.query = '';
    render(data, state);
    return document.querySelector('#catalog').innerHTML;
  })()`, c);
  const album = catalogSectionChunk(html, 'tier-the_album', 'tier-radio');
  const trailers = catalogSectionChunk(html, 'tier-official_promo', 'tier-score');
  assert.deepEqual(catalogRowIds(album), THE_ALBUM_SECTION_ORDER);
  assert.doesNotMatch(album, /id="t3-flower-in-a-hurricane"/);
  assert.match(trailers, /id="t3-flower-in-a-hurricane"/);
  assert.match(album, /<h3 class="subsection-title">Deluxe Edition<\/h3>/);
  assert.match(album, /Tracks 35 to 61. First 23 released 23 Nov 2026; 58 to 61 added 30 Nov 2026/);
  const justice = c.data.entries.find((e) => e.id === 'album-justice-starting-from-zero');
  const deluxeFirst = c.data.entries.find((e) => e.id === 'album-travis-scott-burn-this-shit-down');
  const product = c.data.entries.find((e) => e.id === 'album-gta-vi-the-album');
  assert.equal(justice.albumTrack, 1);
  assert.equal(deluxeFirst.albumTrack, 35);
  assert.equal(product.albumTrack, undefined);
  const justiceCue = vm.runInContext("formatCueLine(data.entries.find(e => e.id === 'album-justice-starting-from-zero'), data)", c);
  const deluxeCue = vm.runInContext("formatCueLine(data.entries.find(e => e.id === 'album-travis-scott-burn-this-shit-down'), data)", c);
  const lateDeluxeCue = vm.runInContext("formatCueLine(data.entries.find(e => e.id === 'album-100-gecs-sensimilla'), data)", c);
  const productCue = vm.runInContext("formatCueLine(data.entries.find(e => e.id === 'album-gta-vi-the-album'), data)", c);
  assert.equal(justiceCue, 'The Album · 20 Nov 2026');
  assert.equal(deluxeCue, 'The Album (Deluxe Edition) · 23 Nov 2026');
  assert.equal(lateDeluxeCue, 'The Album (Deluxe Edition) · 30 Nov 2026');
  assert.equal(productCue, 'The Album · 20 Nov 2026 / Deluxe Edition · 23 Nov 2026');
  assert.match(album, /including the Deluxe Edition/);
  assert.doesNotMatch(album, /debut singles/);
  const kodak = c.data.entries.find((e) => e.id === 'ar-kodak-black');
  const don = c.data.entries.find((e) => e.id === 'ar-don-toliver');
  assert.equal(kodak.track, "Let's Rock");
  assert.equal(kodak.albumTrack, 15);
  assert.equal(don.track, 'TF?');
  assert.equal(don.albumTrack, 18);
});

test('album sources stay on primary Rockstar and storefront links, not news aggregators', () => {
  const c = setup();
  const blocked = /themusicuniverse|gematsu|gamingbible|polygon\.com|ign\.com|nme\.com|musically\.com/i;
  const shared = c.data.sharedSources.the_album || [];
  assert.equal(shared.length > 0, true);
  for (const source of shared) {
    assert.equal(blocked.test(source.url), false, source.url);
    assert.equal(`${source.label}${source.url}`.includes('\u2014'), false);
  }
  const sharedUrls = shared.map((source) => source.url);
  assert.equal(sharedUrls.includes('https://x.com/RockstarGames/status/2123778388296888354'), true);
  assert.equal(sharedUrls.includes('https://x.com/RockstarGames/status/2124867612450386302'), true);
  assert.equal(sharedUrls.includes('https://www.rockstargames.com/VI/music'), true);
  assert.equal(sharedUrls.includes('https://gtavi-thealbum.lnk.to/gtavithealbum'), true);
  assert.equal(sharedUrls.includes('https://gtavi-thealbum.lnk.to/deluxeedition'), true);
  const albumRows = c.data.entries.filter((e) => e.appearanceKey === 'the_album');
  assert.equal(albumRows.length, 61);
  for (const entry of albumRows) {
    for (const source of entry.sources || []) {
      assert.equal(blocked.test(source.url), false, `${entry.id} ${source.url}`);
    }
  }
});

const LATE_DELUXE_IDS = [
  'album-100-gecs-sensimilla',
  'album-favored-nations-there-is-only-us',
  'album-alex-frankel-playa-rosa',
  'album-joe-armon-jones-hotel-alphonso',
];
const DELUXE_23_NOV_POST = 'https://x.com/RockstarGames/status/2124867612450386302';

test('Deluxe tracks 58 to 61 sit after Welcome to Leonida and do not cite the 23 Nov Deluxe X post', () => {
  const c = setup({ stubRender: false });
  const ids = c.data.entries.map((e) => e.id);
  const welcome = ids.indexOf('album-overmono-welcome-to-leonida');
  const realDimez = ids.indexOf('rs-real-dimez');
  assert.equal(welcome >= 0, true);
  assert.equal(realDimez >= 0, true);
  assert.deepEqual(ids.slice(welcome + 1, welcome + 5), LATE_DELUXE_IDS);
  assert.equal(ids[welcome + 5], 'rs-real-dimez');
  const expected = [
    { id: 'album-100-gecs-sensimilla', albumTrack: 58, artists: ['100 gecs'], track: 'Sensimilla' },
    { id: 'album-favored-nations-there-is-only-us', albumTrack: 59, artists: ['Favored Nations'], track: 'There Is Only Us' },
    { id: 'album-alex-frankel-playa-rosa', albumTrack: 60, artists: ['Alex Frankel'], track: 'Playa Rosa' },
    { id: 'album-joe-armon-jones-hotel-alphonso', albumTrack: 61, artists: ['Joe Armon-Jones'], track: 'Hotel Alphonso' },
  ];
  for (const spec of expected) {
    const entry = c.data.entries.find((e) => e.id === spec.id);
    assert.ok(entry, spec.id);
    assert.equal(entry.albumTrack, spec.albumTrack);
    assert.equal(entry.appearanceKey, 'the_album');
    assert.equal(entry.tier, 'official_promo');
    assert.deepEqual(entry.artists, spec.artists);
    assert.equal(entry.track, spec.track);
    assert.equal(entry.appearance, `The Album (Deluxe Edition), track ${spec.albumTrack}`);
    const urls = (entry.sources || []).map((source) => source.url);
    assert.equal(urls.includes(DELUXE_23_NOV_POST), false, spec.id);
    const blob = JSON.stringify(entry);
    assert.equal(blob.includes(DELUXE_23_NOV_POST), false, spec.id);
    assert.equal(blob.includes('\u2014'), false, spec.id);
  }
  const album = catalogSectionChunk(vm.runInContext(`(() => {
    state.tier = 'all';
    state.query = '';
    render(data, state);
    return document.querySelector('#catalog').innerHTML;
  })()`, c), 'tier-the_album', 'tier-radio');
  const deluxeIds = catalogRowIds(album).slice(-4);
  assert.deepEqual(deluxeIds, LATE_DELUXE_IDS);
  const product = c.data.entries.find((e) => e.id === 'album-gta-vi-the-album');
  assert.match(product.note, /27 bonus tracks \(tracks 35 to 61\)/);
  assert.equal(
    (product.sources || []).some((source) => source.url === 'https://music.apple.com/us/album/grand-theft-auto-vi-the-album-deluxe-edition/6839091071'),
    true
  );
  assert.equal(
    (product.sources || []).some((source) => source.url === 'https://open.spotify.com/album/2O7j5mKjiyJRLNUo4RZKzs'),
    true
  );
  assert.equal(
    (product.sources || []).some((source) => source.url === 'https://music.apple.com/us/album/grand-theft-auto-vi-the-album-deluxe-edition/6837496123'),
    true
  );
});


