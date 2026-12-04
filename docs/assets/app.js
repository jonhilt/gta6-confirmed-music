const TIER_LABEL = {
  official_promo: "Official promo",
  the_album: "GTA VI: The Album",
  radio: "Radio",
  rockstar_named: "Rockstar-named",
  artist_reported: "Artist-reported",
  unconfirmed_leak: "Unconfirmed",
};

const TIER_SECTION_LABEL = {
  official_promo: "Trailers",
  score: "Original Score",
  the_album: "GTA VI: The Album",
  radio: "Radio",
  rockstar_named: "Rockstar-named",
  artist_reported: "Artist-reported",
  unconfirmed_leak: "Unconfirmed",
};

const TIER_ORDER = ["official_promo", "score", "the_album", "radio", "rockstar_named", "artist_reported", "unconfirmed_leak"];

const TIER_SECTION_NUM = {
  official_promo: "01",
  score: "02",
  the_album: "03",
  radio: "04",
  rockstar_named: "05",
  artist_reported: "06",
  unconfirmed_leak: "07",
};

const TIER_COPY = {
  official_promo:
    "Music heard in Rockstar trailers and the Extended Look. Choose a full track or jump to the trailer cue.",
  score:
    "Official GTA VI: Original Score singles on streaming. Flower in a Hurricane stays under Trailers because it is heard in the Launch Trailer.",
  the_album: "Original music from Grand Theft Auto VI: The Album, including the Deluxe Edition. Listen to the tracks on YouTube or Spotify, and check the album announcement below.",
  radio:
    "Songs Rockstar played in its in-game radio station previews, grouped by station. Hear each preview on the Radio page.",
  rockstar_named: "Rockstar staff named the artist in an interview. The track may still be unknown.",
  artist_reported:
    "Artist or fan-account claims. We want a link from the artist before treating a row as solid.",
  unconfirmed_leak:
    "Briefly listed, unconfirmed. These names showed up on streaming listings or copyright claims before being pulled. Rockstar, Atlantic and the artists have not confirmed them. We will move them up or remove them as soon as there is an official source.",
};

const EVIDENCE_HEADLINE = {
  official_promo: "Publisher-backed promo credit, with linked sources.",
  rockstar_named: "An artist mention. Not a song credit.",
  artist_reported_needs: "A reported teaser. Proof still pending.",
  artist_reported: "Artist-reported claim with linked sources.",
  unconfirmed_leak: "Unconfirmed listing. Not a confirmed credit.",
};

function isUnconfirmed(entry) {
  return entry?.tier === "unconfirmed_leak";
}

function $(sel, root = document) {
  return root.querySelector(sel);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
    return u.searchParams.get("v");
  } catch {
    return null;
  }
}

function formatTimestamp(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function stationFor(entry, data) {
  const key = entry?.appearanceKey;
  return data?.stations?.[key] || null;
}

function stationSlug(station) {
  return station?.embedKey || "";
}

function stationRadioHref(station) {
  const slug = stationSlug(station);
  return slug ? `radio/#${slug}` : "radio/";
}

function stationHostLine(station) {
  const hosts = station?.hosts || [];
  if (!hosts.length) return "";
  if (hosts.length === 1) return `Hosted by ${hosts[0]}`;
  if (hosts.length === 2) return `Hosted by ${hosts[0]} and ${hosts[1]}`;
  return `Hosted by ${hosts.slice(0, -1).join(", ")}, and ${hosts.at(-1)}`;
}

function previewCueLine(entry) {
  if (entry?.previewCueSeconds == null || Number.isNaN(Number(entry.previewCueSeconds))) return "";
  return `at ${formatTimestamp(entry.previewCueSeconds)} in the preview`;
}

function formatCueLine(entry, data) {
  const key = entry.appearanceKey;
  const station = stationFor(entry, data);
  let slot;
  if (key === "trailer1") slot = "Trailer 1 · 04 Dec 2023";
  if (key === "trailer2") slot = "Trailer 2 · 06 May 2025";
  if (key === "trailer3") slot = "Launch Trailer, 15 Oct 2026";
  if (key === "extendedLook") slot = "Extended Look · 27 Aug 2026";
  if (key === "the_album") {
    const albumTrack = Number(entry.albumTrack);
    if (Number.isFinite(albumTrack) && albumTrack >= 58) slot = "The Album (Deluxe Edition) · 30 Nov 2026";
    else if (Number.isFinite(albumTrack) && albumTrack >= 35) slot = "The Album (Deluxe Edition) · 23 Nov 2026";
    else if (entry.id === "album-gta-vi-the-album") slot = "The Album · 20 Nov 2026 / Deluxe Edition · 23 Nov 2026";
    else slot = "The Album · 20 Nov 2026";
  }
  if (key === "original_score") slot = "GTA VI: Original Score, 28 Oct 2026 NZ / 29 Oct elsewhere";
  if (key === "interview") slot = "Named by Rockstar · Aug 2026";
  if (key === "artist_claim") slot = "Artist teaser · Sep 2026";
  if (key === "unconfirmed_leak") slot = entry.appearance;
  if (station) slot = `${station.name} · Radio preview · 8 Oct 2026`;
  if (!slot) slot = entry.appearance;

  const cue = entry.cueSeconds ?? entry.previewCueSeconds;
  if (entry.tier === "official_promo" && cue != null) {
    return `${slot} · ${formatTimestamp(cue)}`;
  }
  return slot;
}

function spotifyTrackId(entry) {
  const id = entry?.spotifyTrackId;
  if (typeof id !== "string") return null;
  const trimmed = id.trim();
  if (!/^[A-Za-z0-9]{22}$/.test(trimmed)) return null;
  return trimmed;
}

function spotifyEmbedUrl(trackId) {
  return `https://open.spotify.com/embed/track/${trackId}`;
}

function spotifyOpenUrl(trackId) {
  return `https://open.spotify.com/track/${trackId}`;
}

function youtubeVideoId(entry) {
  const id = entry?.youtubeVideoId;
  if (typeof id !== "string") return null;
  const trimmed = id.trim();
  if (!/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return null;
  return trimmed;
}

function youtubeEmbedUnplayable(code) {
  return code === 100 || code === 101 || code === 150;
}

function youtubeWatchFromId(id, startSeconds) {
  const url = new URL(`https://www.youtube.com/watch?v=${id}`);
  if (startSeconds) url.searchParams.set("t", String(Math.floor(startSeconds)));
  return url.toString();
}

function sharedSourcesFor(entry, data) {
  const key = entry?.appearanceKey;
  const list = data?.sharedSources?.[key];
  return Array.isArray(list) ? list : [];
}

function sourceCount(entry, data) {
  return (entry.sources || []).length + sharedSourcesFor(entry, data).length;
}

function videoMeta(data, entry) {
  const key = entry.appearanceKey;
  if (!key || !data.officialVideos?.[key]) return null;
  const rec = data.officialVideos[key];
  const id = youtubeId(rec.url);
  if (!id) return null;
  const start = entry.cueSeconds ?? 0;
  return { ...rec, id, start, embedRestricted: Boolean(rec.embedRestricted) };
}

function ytSource(entry, data, source = "trailer") {
  const trailer = videoMeta(data, entry);
  if (trailer && (source === "trailer" || !youtubeVideoId(entry))) {
    return {
      videoId: trailer.id,
      start: trailer.start,
      label: trailer.label,
      url: trailer.url,
      embedRestricted: Boolean(trailer.embedRestricted),
    };
  }
  const id = youtubeVideoId(entry);
  if (!id) return null;
  return {
    videoId: id,
    start: 0,
    label: "Official full track on YouTube",
    url: youtubeWatchFromId(id),
    embedRestricted: false,
  };
}

function canPlay(entry, data) {
  if (isUnconfirmed(entry) || entry?.previewSource === "none") return false;
  return Boolean(ytSource(entry, data) || spotifyTrackId(entry));
}

function playVariant(entry, data) {
  const yt = ytSource(entry, data);
  const sp = Boolean(spotifyTrackId(entry));
  if (sp && yt) return "play-both";
  if (sp && !yt) return "play-audio";
  return "play-video";
}

function radioVideos(data, source = "full") {
  const seen = new Set();
  const list = [];
  for (const entry of data.entries) {
    if (isUnconfirmed(entry)) continue;
    const yt = ytSource(entry, data, source);
    if (!yt || yt.embedRestricted) continue;
    if (seen.has(yt.videoId)) continue;
    seen.add(yt.videoId);
    list.push({
      videoId: yt.videoId,
      start: yt.start || 0,
      label: yt.label,
      url: yt.url,
      firstEntryId: entry.id,
    });
  }
  return list;
}

function entriesForVideo(data, videoId) {
  return data.entries
    .filter((entry) => ytSource(entry, data)?.videoId === videoId)
    .sort((a, b) => (ytSource(a, data).start || 0) - (ytSource(b, data).start || 0));
}

function entryAtTime(data, videoId, seconds) {
  const rows = entriesForVideo(data, videoId);
  if (!rows.length) return null;
  let current = rows[0];
  for (const row of rows) {
    const start = ytSource(row, data).start || 0;
    if (seconds + 0.35 >= start) current = row;
  }
  return current;
}

function sourceRole(label, entry) {
  const lower = label.toLowerCase();
  if (isUnconfirmed(entry) || entry.status === "unconfirmed") {
    if (lower.includes("videotech") || lower.includes("igrandtheftauto") || lower.includes("carrero")) {
      return "Discovery only. Not proof.";
    }
    if (lower.includes("instagram")) return "Artist visual teaser. Does not name the song.";
    if (lower.includes("consequence") || lower.includes("beebom")) return "Secondary news report.";
  }
  if (entry.status === "needs_primary_source" && lower.includes("videotech")) {
    return "Discovery only. Not proof.";
  }
  if (lower.includes("dazed")) return "Primary interview source.";
  if (lower.includes("rockstar youtube")) return "Official publisher video.";
  if (lower.includes("gta vi music page")) {
    return lower.includes("preview")
      ? "Official publisher station page."
      : "Official publisher music page.";
  }
  if (lower.includes("rockstar newswire")) return "Official publisher announcement.";
  if (lower.includes("rockstar games on x") || lower.includes("the album official store")) {
    return "Official publisher announcement.";
  }
  if (lower.includes("spotify album") || lower.includes("apple music album") || lower.includes("apple music deluxe album")) {
    return lower.includes("deluxe")
      ? "Official streaming page for The Album Deluxe Edition."
      : "Official streaming page for The Album.";
  }
  if (lower.includes("official spotify track") || lower.includes("official spotify single") || lower.includes("apple music track")) {
    return entry.appearanceKey === "the_album"
      ? "Official streaming page for this album track."
      : "Official streaming page for this track.";
  }
  if (
    lower.includes("official audio on youtube") ||
    lower.includes("official video on youtube") ||
    lower.includes("official visualizer on youtube")
  ) {
    return "Official video for this track.";
  }
  if (lower.includes("atlantic records youtube")) return "Official label video for this album track.";
  if (lower.includes("linkfire hub")) {
    if (lower.includes("original score")) return "Official smart link for the Original Score album.";
    if (lower.includes("deluxe")) return "Official smart link for The Album Deluxe Edition.";
    if (entry.id === "album-gta-vi-the-album") return "Official smart link for The Album.";
    return entry.appearanceKey === "the_album"
      ? "Official smart link for this album track."
      : "Official smart link for this track.";
  }
  if (lower.includes("atlantic records")) return "Label announcement (track titles).";
  if (lower.includes("push square") || lower.includes("ign")) return "Secondary news report.";
  return "Supporting citation.";
}

function evidenceSummary(entry, artists) {
  if (entry.note) return entry.note;
  const name = entry.artists[0];
  const rec = artists[name];
  return rec?.blurb || entry.appearance;
}

function evidenceHeadline(entry) {
  if (entry.tier === "official_promo") return EVIDENCE_HEADLINE.official_promo;
  if (entry.tier === "rockstar_named") return EVIDENCE_HEADLINE.rockstar_named;
  if (isUnconfirmed(entry)) return EVIDENCE_HEADLINE.unconfirmed_leak;
  if (entry.status === "needs_primary_source") return EVIDENCE_HEADLINE.artist_reported_needs;
  return EVIDENCE_HEADLINE.artist_reported;
}

function externalIcon() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 3h7v7h-2V6.41l-9.29 9.3-1.42-1.42 9.3-9.29H14V3ZM5 5h6V3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2v-6h-2v6H5V5Z"/></svg>`;
}

function lucideIcon(name, size = 16) {
  const inner = {
    play: `<polygon points="6 3 20 12 6 21 6 3"/>`,
    headphones: `<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>`,
    "chevron-up": `<path d="m18 15-6-6-6 6"/>`,
    "arrow-up-right": `<path d="M7 7h10v10"/><path d="M7 17 17 7"/>`,
    "clock-3": `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16.5 12"/>`,
  }[name];
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

function renderSourceItems(sources, entry) {
  return (sources || [])
    .map(
      (s) => `
        <div class="source-item">
          <a class="source-link" href="${escapeHtml(s.url)}" rel="noopener noreferrer">
            <span>${escapeHtml(s.label)}</span>
            ${externalIcon()}
          </a>
          <p class="source-role">${escapeHtml(sourceRole(s.label, entry))}</p>
        </div>`
    )
    .join("");
}

function sharedSourcesLabel(entry, data) {
  if (stationFor(entry, data)) return "Shared station sources";
  if (entry.appearanceKey === "the_album") return "Shared album sources";
  return "Shared sources";
}

function stationEmbedFrame(station, key, state) {
  const loaded = state.loadedStationEmbed === key;
  const src = station.embedUrl;
  if (!src) {
    return `<p class="station-player-fallback"><a href="${escapeHtml(station.previewPage)}" rel="noopener noreferrer">Open ${escapeHtml(station.name)} on Rockstar</a></p>`;
  }
  const frame = loaded
    ? `<iframe title="${escapeHtml(`${station.name} official station preview`)}" src="${escapeHtml(src)}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`
    : `<button type="button" class="station-player-load" data-action="load-station-embed" data-station-key="${escapeHtml(key)}" aria-label="${escapeHtml(`Load official ${station.name} station preview`)}">
        ${lucideIcon("play", 14)}<span>Load official player</span>
      </button>`;
  return `
    <div class="station-player">
      <p class="station-player-label">Official station preview</p>
      <div class="station-player-frame" data-station-embed="${escapeHtml(key)}">${frame}</div>
      <a class="station-player-link" href="${escapeHtml(station.previewPage)}" rel="noopener noreferrer">
        ${escapeHtml(station.name)} on Rockstar
        ${externalIcon()}
      </a>
    </div>`;
}

function renderRadioTrack(entry) {
  const cue = previewCueLine(entry);
  const title = entry.track ? `“${escapeHtml(entry.track)}”` : "Track not specified";
  return `
    <li class="radio-track">
      <p class="radio-track-name">${entry.artists.map(escapeHtml).join(", ")} · ${title}</p>
      ${cue ? `<p class="radio-track-cue">${escapeHtml(cue)}</p>` : ""}
    </li>`;
}

function renderRadioCard(station, key, tracks, state) {
  const slug = stationSlug(station) || key;
  const hosts = stationHostLine(station);
  return `
    <section class="station-card" id="${escapeHtml(slug)}" data-station-card="${escapeHtml(key)}">
      <header class="station-card-head">
        <h2 class="station-card-title">${escapeHtml(station.name)}</h2>
        ${hosts ? `<p class="station-card-hosts">${escapeHtml(hosts)}</p>` : ""}
      </header>
      ${stationEmbedFrame(station, key, state)}
      <ul class="radio-track-list">
        ${tracks.map(renderRadioTrack).join("")}
      </ul>
    </section>`;
}

function renderRadio(data, state) {
  const root = $("#radio-stations");
  if (!root) return;
  const keys = Object.keys(data.stations || {});
  root.innerHTML = keys
    .map((key) => {
      const station = data.stations[key];
      const tracks = data.entries.filter((e) => e.appearanceKey === key);
      return renderRadioCard(station, key, tracks, state);
    })
    .join("");
}

function unloadRadioEmbeds() {
  const root = $("#radio-stations");
  if (!root || typeof root.querySelectorAll !== "function") return;
  root.querySelectorAll("iframe").forEach((frame) => {
    frame.src = "about:blank";
  });
}

function renderSourceList(entry, data) {
  const own = renderSourceItems(entry.sources || [], entry);
  const shared = sharedSourcesFor(entry, data);
  if (!shared.length) return own;
  return `${own}
    <p class="panel-eyebrow source-shared-label">${escapeHtml(sharedSourcesLabel(entry, data))}</p>
    ${renderSourceItems(shared, entry)}`;
}

function renderDetailsPanel(entry, data, artists) {
  const headline = evidenceHeadline(entry);
  const body = evidenceSummary(entry, artists);
  const artist = entry.artists
    .map((name) => artists[name])
    .find((rec) => rec?.blurb);
  const summary = body && body !== artist?.blurb
    ? `<p class="evidence-body">${escapeHtml(body)}</p>`
    : "";
  const citation = artist?.cite
    ? ` <a href="${escapeHtml(artist.cite)}" rel="noopener noreferrer">cite</a>`
    : "";
  const blurb = artist
    ? `<p class="evidence-body">${escapeHtml(artist.blurb)}${citation}</p>`
    : "";

  return `
    <div class="row-panel" id="panel-${escapeHtml(entry.id)}" data-panel-for="${escapeHtml(entry.id)}">
      <div class="row-panel-inner">
        <div>
          <p class="panel-eyebrow">The source / ${escapeHtml(TIER_LABEL[entry.tier])}</p>
          <h3 class="evidence-headline">${escapeHtml(headline)}</h3>
          ${summary}
          ${blurb}
          <p class="evidence-disclosure">Summary of the linked reporting, not a direct quotation.</p>
        </div>
        <div class="source-list-wrap">
          <p class="panel-eyebrow">Source references</p>
          <div class="source-list">${renderSourceList(entry, data)}</div>
        </div>
      </div>
    </div>`;
}

function playButton(entry, state) {
  if (!canPlay(entry, state.data)) return "";
  const playing = state.playingId === entry.id;
  const restricted = playing && state.provider === "youtube" && ytSource(entry, state.data, state.videoSource)?.embedRestricted;
  const variant = playVariant(entry, state.data);
  const label = playing
    ? restricted ? "Selected" : "Playing"
    : variant === "play-audio"
      ? "Play audio"
      : variant === "play-both"
        ? "Play"
        : "Play video";
  const icon = lucideIcon(playing ? "headphones" : variant === "play-audio" ? "headphones" : "play", 14);
  return `
    <button
      type="button"
      class="row-action row-action--play${playing ? " is-playing" : ""}"
      data-action="play-entry"
      data-id="${escapeHtml(entry.id)}"
      aria-pressed="${String(playing)}"
      aria-label="${escapeHtml(playing ? restricted ? "Selected in player. Open on YouTube to watch." : "Now playing in Leonida Radio" : label)}"
    >
      ${icon}<span class="row-action-label">${escapeHtml(label)}</span>
    </button>`;
}

function sourceButton(entry, state) {
  const count = sourceCount(entry, state.data);
  if (!count) return "";
  const open = state.expandedId === entry.id;
  const awaiting = entry.status === "needs_primary_source";
  const label = awaiting ? "Awaiting" : "Sources";
  return `
    <button
      type="button"
      class="row-action row-action--sources${open ? " is-open" : ""}"
      data-action="toggle-details"
      data-id="${escapeHtml(entry.id)}"
      aria-expanded="${String(open)}"
    >
      <span class="row-action-label">${escapeHtml(label)}</span>
      ${lucideIcon(open ? "chevron-up" : awaiting ? "clock-3" : "arrow-up-right", 12)}
    </button>`;
}

function stationRadioLink(entry, data) {
  const station = stationFor(entry, data);
  if (!station) return "";
  return `<p class="row-radio-link"><a href="${escapeHtml(stationRadioHref(station))}">Hear it on ${escapeHtml(station.name)}</a></p>`;
}

function alsoOnAlbumLine(entry) {
  if (!String(entry?.note || "").includes("Also on The Album")) return "";
  return `<p class="row-radio-link">Also on The Album</p>`;
}

function renderRow(entry, indexNum, state) {
  const expanded = state.expandedId === entry.id;
  const playing = state.playingId === entry.id;
  const anchored = state.anchorId === entry.id;
  const track = entry.track
    ? `<p class="row-track">“${escapeHtml(entry.track)}”</p>`
    : `<p class="row-track is-empty">Track not specified</p>`;
  const classes = [
    "index-row",
    `index-row--${entry.tier}`,
    expanded ? "is-active" : "",
    playing ? "is-playing" : "",
    anchored ? "is-anchor" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `
    <article class="${classes}" id="${escapeHtml(entry.id)}" data-id="${escapeHtml(entry.id)}">
      <div class="row-summary">
        <span class="row-num">${String(indexNum).padStart(2, "0")}</span>
        <div class="row-identity">
          <h3 class="row-artist">${entry.artists.map(escapeHtml).join(", ")}</h3>
          ${track}
          <p class="row-cue">${escapeHtml(formatCueLine(entry, state.data))}</p>
          ${alsoOnAlbumLine(entry)}
          ${stationRadioLink(entry, state.data)}
        </div>
        <p class="row-evidence">${
          isUnconfirmed(entry)
            ? `<span class="row-badge row-badge--unconfirmed">Unconfirmed</span>`
            : escapeHtml(TIER_LABEL[entry.tier])
        }</p>
        <div class="row-actions">${playButton(entry, state)}</div>
        <div class="row-source">${sourceButton(entry, state)}</div>
      </div>
      ${expanded ? renderDetailsPanel(entry, state.data, state.data.artists) : ""}
    </article>`;
}

function matchesQuery(entry, q, data) {
  if (!q) return true;
  const station = stationFor(entry, data);
  const hay = [
    ...entry.artists,
    entry.track || "",
    entry.appearance,
    entry.note || "",
    station?.name || "",
    ...(station?.hosts || []),
  ]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

function catalogSection(entry) {
  if (entry.tier === "official_promo" && String(entry.appearanceKey || "").startsWith("radio_")) {
    return "radio";
  }
  if (entry.tier === "official_promo" && entry.appearanceKey === "the_album") {
    return "the_album";
  }
  if (entry.tier === "official_promo" && entry.appearanceKey === "original_score") {
    return "score";
  }
  return entry.tier;
}

const MONTH_INDEX = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function parseAppearanceDate(text) {
  const match = String(text || "").match(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})\b/i);
  if (!match) return null;
  const month = MONTH_INDEX[match[2].slice(0, 3).toLowerCase()];
  if (month == null) return null;
  return Date.UTC(Number(match[3]), month, Number(match[1]));
}

function trailerReleasedAt(entry, data) {
  const rec = data?.officialVideos?.[entry?.appearanceKey];
  if (rec?.released) {
    const fromVideo = Date.parse(rec.released);
    if (!Number.isNaN(fromVideo)) return fromVideo;
  }
  return parseAppearanceDate(entry?.appearance) ?? Number.POSITIVE_INFINITY;
}

function sortTrailerRows(rows, data) {
  return rows
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const byDate = trailerReleasedAt(a.entry, data) - trailerReleasedAt(b.entry, data);
      if (byDate) return byDate;
      const cueA = a.entry.cueSeconds;
      const cueB = b.entry.cueSeconds;
      const aHasCue = cueA != null && !Number.isNaN(Number(cueA));
      const bHasCue = cueB != null && !Number.isNaN(Number(cueB));
      if (aHasCue && bHasCue && Number(cueA) !== Number(cueB)) return Number(cueA) - Number(cueB);
      if (aHasCue !== bHasCue) return aHasCue ? -1 : 1;
      return a.index - b.index;
    })
    .map((item) => item.entry);
}

function albumTrackNumber(entry) {
  const n = Number(entry?.albumTrack);
  return Number.isFinite(n) ? n : null;
}

function sortAlbumRows(rows) {
  return rows
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const an = albumTrackNumber(a.entry);
      const bn = albumTrackNumber(b.entry);
      if (an == null && bn == null) return a.index - b.index;
      if (an == null) return -1;
      if (bn == null) return 1;
      if (an !== bn) return an - bn;
      return a.index - b.index;
    })
    .map((item) => item.entry);
}

function filteredEntries(data, state) {
  return data.entries.filter((e) => {
    if (state.tier !== "all" && catalogSection(e) !== state.tier) return false;
    return matchesQuery(e, state.query.trim().toLowerCase(), data);
  });
}

function render(data, state, options = {}) {
  state.data = data;
  window.__catalogData = data;
  const root = $("#catalog");
  if (!root) return;
  const filtered = filteredEntries(data, state);
  const total = data.entries.filter((e) => !isUnconfirmed(e)).length;
  const leakCount = data.entries.filter(isUnconfirmed).length;
  const scrollY = options.preserveScroll ? window.scrollY : null;

  const awaitingPrimary = data.entries.filter((e) => e.status === "needs_primary_source").length;
  const kicker = $("#hero-kicker");
  if (kicker) {
    kicker.textContent = `The sound of Leonida / ${total} entries · updated ${data.updated}`;
  }
  const introMeta = $("#intro-meta");
  if (introMeta) {
    const bits = [];
    if (awaitingPrimary > 0) {
      bits.push(`${awaitingPrimary} artist-reported row${awaitingPrimary === 1 ? "" : "s"} still need a primary link`);
    }
    if (leakCount > 0) {
      bits.push(`${leakCount} unconfirmed row${leakCount === 1 ? "" : "s"} sit below the confirmed list`);
    }
    introMeta.textContent = bits.join(". ");
  }
  const leakKey = $(".tier-key--leak");
  if (leakKey) leakKey.hidden = leakCount === 0;

  if (!filtered.length) {
    root.innerHTML = `<p class="empty">No rows match that filter.</p>`;
    return;
  }

  let globalNum = 0;
  const chunks = [];
  const head = `<div class="table-head" aria-hidden="true">
    <span>#</span><span>Artist / track</span><span>Evidence</span><span>Play</span><span>Source</span>
  </div>`;

  for (const tier of TIER_ORDER) {
    if (state.tier !== "all" && state.tier !== tier) continue;
    const rows = filtered.filter((e) => catalogSection(e) === tier);
    if (!rows.length) continue;

    const renderRows = (list) =>
      list
        .map((entry, index) => {
          if (tier === "unconfirmed_leak") return renderRow(entry, index + 1, state);
          globalNum += 1;
          return renderRow(entry, globalNum, state);
        })
        .join("");

    let bodyHtml = "";
    if (tier === "artist_reported") {
      const solid = rows.filter((e) => e.status !== "needs_primary_source");
      const waiting = rows.filter((e) => e.status === "needs_primary_source");
      if (solid.length) bodyHtml = `<div class="index-list">${head}${renderRows(solid)}</div>`;
      if (waiting.length) {
        const waitingBlock = `<div class="index-list">${solid.length ? "" : head}${renderRows(waiting)}</div>`;
        bodyHtml += solid.length
          ? `<div class="subsection">
              <h3 class="subsection-title">Awaiting primary source</h3>
              <p class="subsection-copy">Discovery breadcrumbs only. Not Rockstar-verified soundtrack credits.</p>
              ${waitingBlock}
            </div>`
          : waitingBlock;
      }
    } else if (tier === "official_promo") {
      bodyHtml = `<div class="index-list">${head}${renderRows(sortTrailerRows(rows, state.data))}</div>`;
    } else if (tier === "the_album") {
      const sorted = sortAlbumRows(rows);
      const standard = sorted.filter((entry) => {
        const n = albumTrackNumber(entry);
        return n == null || n < 35;
      });
      const deluxe = sorted.filter((entry) => albumTrackNumber(entry) >= 35);
      const renderAlbumRows = (list) =>
        list
          .map((entry) => {
            globalNum += 1;
            const n = albumTrackNumber(entry);
            return renderRow(entry, n == null ? 0 : n, state);
          })
          .join("");
      const standardHtml = `<div class="index-list">${head}${renderAlbumRows(standard)}</div>`;
      const deluxeHtml = deluxe.length
        ? `<div class="subsection">
              <h3 class="subsection-title">Deluxe Edition</h3>
              <p class="subsection-copy">Tracks 35 to 61. First 23 released 23 Nov 2026; 58 to 61 added 30 Nov 2026.</p>
              <div class="index-list">${renderAlbumRows(deluxe)}</div>
            </div>`
        : "";
      bodyHtml = `${standardHtml}${deluxeHtml}`;
    } else if (tier === "radio") {
      const stations = state.data.stations || {};
      const seen = new Set();
      const groups = [];
      for (const key of Object.keys(stations)) {
        const list = rows.filter((e) => e.appearanceKey === key);
        if (!list.length) continue;
        seen.add(key);
        groups.push({ title: stations[key].name, list });
      }
      const leftover = rows.filter((e) => !seen.has(e.appearanceKey));
      if (leftover.length) groups.push({ title: null, list: leftover });
      bodyHtml = groups
        .map((group, index) => {
          const listHtml = `<div class="index-list">${index === 0 ? head : ""}${renderRows(group.list)}</div>`;
          if (!group.title) return listHtml;
          return `<div class="subsection">
              <h3 class="subsection-title">${escapeHtml(group.title)}</h3>
              ${listHtml}
            </div>`;
        })
        .join("");
    } else {
      bodyHtml = `<div class="index-list">${head}${renderRows(rows)}</div>`;
    }

    chunks.push(`
      <section class="tier-section tier-section--${tier}" id="tier-${tier}">
        <div class="tier-header">
          <div class="tier-header-title">
            <span class="tier-header-num">${TIER_SECTION_NUM[tier]}</span>
            <h2 class="tier-header-name">${TIER_SECTION_LABEL[tier] || TIER_LABEL[tier]}</h2>
          </div>
          <span class="tier-header-count">${rows.length} ${rows.length === 1 ? "entry" : "entries"}</span>
        </div>
        <p class="tier-description">${TIER_COPY[tier]}</p>
        ${bodyHtml}
      </section>`);
  }

  root.innerHTML = chunks.join("");
  if (scrollY != null) window.scrollTo(0, scrollY);
}

function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (window.__ytApiPromise) return window.__ytApiPromise;
  window.__ytApiPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
    }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === "function") prev();
      resolve(window.YT);
    };
  });
  return window.__ytApiPromise;
}

function loadSpotifyApi() {
  if (window.__spotifyApiPromise) return window.__spotifyApiPromise;
  window.__spotifyApiPromise = new Promise((resolve) => {
    window.onSpotifyIframeApiReady = resolve;
    const script = document.createElement("script");
    script.src = "https://open.spotify.com/embed/iframe-api/v1";
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return window.__spotifyApiPromise;
}

function playerController(state) {
  const ytHost = $("#yt-host");
  const spotifyHost = $("#spotify-host");
  const empty = $("#dock-empty");
  const providers = $("#dock-providers");
  const outbound = $("#dock-outbound");
  const startBtn = $("#dock-start");
  if (!ytHost) return { sync() {}, playEntry() {}, startRadio() {} };

  function setVisualizerPlaying(playing) {
    $(".hero-graphic")?.classList.toggle("is-playing", playing);
  }

  let spotifyController = null;
  let spotifyGeneration = 0;
  let ytPlayer = null;
  let playerReady = null;
  let playbackRequest = 0;
  let playbackError = false;
  let cueTimer = null;
  let ignoreEnded = false;

  function selectedYoutube(entry) {
    return ytSource(entry, state.data, state.videoSource);
  }

  function videos() {
    return radioVideos(state.data, state.sourcePreference === "trailer" ? "trailer" : "full");
  }

  function currentEntry() {
    return state.data.entries.find((e) => e.id === state.playingId) || null;
  }

  function setPlaying(id, opts = {}) {
    state.playingId = id;
    if (!opts.keepMode) state.radioMode = opts.radioMode ?? state.radioMode;
    render(state.data, state, { preserveScroll: true });
    syncDock();
  }

  function nextVideoIndex(videoId) {
    const list = videos();
    const idx = list.findIndex((v) => v.videoId === videoId);
    if (idx < 0) {
      const currentIndex = state.data.entries.findIndex((entry) => entry.id === state.playingId);
      const nextIndex = list.findIndex((video) => state.data.entries.findIndex((entry) => entry.id === video.firstEntryId) > currentIndex);
      return nextIndex < 0 ? 0 : nextIndex;
    }
    return (idx + 1) % list.length;
  }

  function syncDock() {
    const entry = currentEntry();
    $("#player-dock")?.classList.toggle("has-selection", Boolean(entry));
    const yt = entry ? selectedYoutube(entry) : null;
    const sp = entry ? spotifyTrackId(entry) : null;
    const kicker = $("#dock-kicker");
    const status = $("#dock-status");
    const track = $("#dock-track");
    const artist = $("#dock-artist");
    const note = $("#dock-note");
    const navStatus = $("#nav-radio-status");
    const radioEntry = document.querySelector(".radio-entry");

    const inRadio = state.provider === "youtube" && state.radioMode;
    if (kicker) kicker.textContent = inRadio ? "Leonida Radio" : "From the list";
    if (status) {
      status.textContent = inRadio
        ? "Playlist mode / auto-advance on"
        : state.provider === "spotify"
          ? "Spotify · this track only"
          : "Single video · return to radio to auto-advance";
    }
    if (track) {
      track.textContent = entry?.track || (inRadio ? "Known tracks. On rotation." : "Select a track");
    }
    if (artist) {
      artist.textContent = entry
        ? `${entry.artists.join(", ")}${yt ? ` / ${yt.label}` : ""}`
        : "YouTube radio · official uploads only";
    }
    if (note) {
      note.textContent = yt?.embedRestricted
        ? "Open on YouTube to watch at the verified cue. Radio skips this upload."
        : inRadio
          ? "Radio plays official YouTube videos in list order. When a video ends, the next one starts."
          : state.provider === "spotify"
            ? "Listening to the full track on Spotify."
            : "Playing in the shared dock. We do not host the file.";
    }
    if (navStatus) {
      navStatus.textContent = state.playingId ? (inRadio ? "● Radio open" : "From the list") : "YouTube playlist";
    }
    if (radioEntry && radioEntry.tagName === "BUTTON") {
      radioEntry.classList.toggle("is-live", Boolean(state.playingId) && inRadio);
    }
    if (startBtn) startBtn.textContent = state.playingId && state.provider === "youtube" ? "Next video" : "Start radio";

    if (providers) {
      const trailer = entry && videoMeta(state.data, entry);
      const options = [
        entry && youtubeVideoId(entry) && { id: "full", label: "Full track", detail: "YouTube" },
        trailer && { id: "trailer", label: trailer.label.replace("Rockstar ", ""), detail: `${Math.floor(trailer.start / 60)}:${String(trailer.start % 60).padStart(2, "0")} · Trailer cue` },
        sp && { id: "spotify", label: "Spotify", detail: "Full track" },
      ].filter(Boolean);
      const active = state.provider === "spotify" ? "spotify" : state.videoSource;
      providers.hidden = options.length < 2;
      providers.innerHTML = options.map((option) => `
        <button type="button" class="provider-tab${active === option.id ? " is-active" : ""}" aria-pressed="${active === option.id}" data-action="set-provider" data-source="${option.id}">
          ${escapeHtml(option.label)} <small>${escapeHtml(option.detail)}</small>
        </button>`).join("");
    }

    if (outbound) {
      if (state.provider === "spotify" && sp) {
        outbound.hidden = false;
        outbound.href = spotifyOpenUrl(sp);
        outbound.textContent = "Open on Spotify";
      } else if (yt) {
        outbound.hidden = false;
        outbound.href = youtubeWatchFromId(yt.videoId, yt.start);
        outbound.textContent = "Open on YouTube";
      } else {
        outbound.hidden = true;
      }
    }

    const showSpotify = Boolean(entry && state.provider === "spotify" && sp);
    const showYt = Boolean(entry && state.provider === "youtube" && yt && !yt.embedRestricted && ytPlayer && !playbackError);
    if (spotifyHost) {
      spotifyHost.hidden = !showSpotify;
      if (showSpotify) {
        const src = `${spotifyEmbedUrl(sp)}?utm_source=generator`;
        if (spotifyHost.dataset.track !== sp) {
          const generation = ++spotifyGeneration;
          spotifyController?.destroy();
          spotifyController = null;
          spotifyHost.dataset.track = sp;
          spotifyHost.innerHTML = `<iframe title="Spotify Embed: ${escapeHtml(entry.track || "Official track")}" src="${escapeHtml(src)}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
          loadSpotifyApi().then((api) => {
            if (!api || generation !== spotifyGeneration || state.provider !== "spotify") return;
            const mount = document.createElement("div");
            spotifyHost.replaceChildren(mount);
            api.createController(mount, { uri: `spotify:track:${sp}`, width: "100%", height: "100%" }, (controller) => {
              if (generation !== spotifyGeneration || state.provider !== "spotify") {
                controller.destroy();
                return;
              }
              spotifyController = controller;
              controller.addListener("playback_update", ({ data }) => {
                if (generation !== spotifyGeneration || state.provider !== "spotify") return;
                setVisualizerPlaying(data.isPaused === false && data.isBuffering === false);
              });
            });
          });
        }
      } else {
        spotifyGeneration++;
        spotifyController?.destroy();
        spotifyController = null;
        spotifyHost.replaceChildren();
        delete spotifyHost.dataset.track;
      }
    }
    ytHost.hidden = !showYt;
    if (empty) {
      empty.hidden = showSpotify || showYt;
      const apple = typeof entry?.appleMusicUrl === "string" ? entry.appleMusicUrl.trim() : "";
      empty.innerHTML = playbackError && yt && state.provider === "youtube"
        ? `<div class="dock-restricted">
            <strong>Not playable here</strong>
            <p>This YouTube upload cannot play in the catalog player.</p>
            <a class="dock-outbound" href="${escapeHtml(youtubeWatchFromId(yt.videoId, yt.start))}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>
            ${sp ? `<a class="dock-outbound" href="${escapeHtml(spotifyOpenUrl(sp))}" target="_blank" rel="noopener noreferrer">Open on Spotify ↗</a>` : ""}
            ${apple ? `<a class="dock-outbound" href="${escapeHtml(apple)}" target="_blank" rel="noopener noreferrer">Open on Apple Music ↗</a>` : ""}
          </div>`
        : yt?.embedRestricted && state.provider === "youtube"
        ? `<div class="dock-restricted">
            <strong>Age-restricted video</strong>
            <p>${escapeHtml(yt.label)} can only be watched on YouTube. You may need to sign in to verify your age.</p>
            <a class="dock-outbound" href="${escapeHtml(youtubeWatchFromId(yt.videoId, yt.start))}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>
          </div>`
        : entry ? "<p>Loading YouTube video…</p>" : "<p>Start radio to cycle official YouTube videos.</p>";
    }
  }

  function stopCueTimer() {
    if (cueTimer) {
      clearInterval(cueTimer);
      cueTimer = null;
    }
  }

  function startCueTimer(videoId) {
    stopCueTimer();
    cueTimer = setInterval(() => {
      if (!ytPlayer || typeof ytPlayer.getCurrentTime !== "function") return;
      if (state.provider !== "youtube" || state.videoSource !== "trailer") return;
      const t = ytPlayer.getCurrentTime();
      const match = entryAtTime(state.data, videoId, t);
      if (match && match.id !== state.playingId) {
        setPlaying(match.id, { radioMode: state.radioMode });
      }
    }, 800);
  }

  function ensurePlayer() {
    if (playerReady) return playerReady;
    playerReady = (async () => {
      await loadYouTubeApi();
      ytHost.replaceChildren();
      const mount = document.createElement("div");
      mount.id = "yt-player-mount";
      ytHost.appendChild(mount);
      await new Promise((resolve) => {
        ytPlayer = new window.YT.Player("yt-player-mount", {
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 1,
            rel: 0,
            modestbranding: 1,
            origin: location.origin,
          },
          events: {
            onReady() {
              resolve();
            },
            onStateChange(event) {
              if (state.provider !== "youtube" || playbackError) return;
              setVisualizerPlaying(event.data === window.YT.PlayerState.PLAYING);
              if (event.data === window.YT.PlayerState.ENDED) {
                if (ignoreEnded) return;
                if (state.provider === "youtube" && state.radioMode) {
                  playNextVideo();
                }
              }
              if (event.data === window.YT.PlayerState.PLAYING) {
                const id = ytPlayer.getVideoData?.().video_id;
                if (id) startCueTimer(id);
              }
            },
            onError(event) {
              if (state.provider !== "youtube") return;
              setVisualizerPlaying(false);
              stopCueTimer();
              if (typeof ytPlayer?.pauseVideo === "function") ytPlayer.pauseVideo();
              playbackRequest++;
              const entry = currentEntry();
              const sp = entry ? spotifyTrackId(entry) : null;
              if (youtubeEmbedUnplayable(event?.data) && sp) {
                playbackError = false;
                state.provider = "spotify";
                state.radioMode = false;
                setPlaying(entry.id, { radioMode: false });
                return;
              }
              playbackError = true;
              state.radioMode = false;
              syncDock();
            },
          },
        });
      });
      return ytPlayer;
    })();
    return playerReady;
  }

  async function loadVideo(videoId, start, request) {
    ignoreEnded = true;
    await ensurePlayer();
    if (request !== playbackRequest || state.provider !== "youtube") return;
    ytPlayer.loadVideoById({ videoId, startSeconds: start || 0 });
    startCueTimer(videoId);
    setTimeout(() => {
      if (request === playbackRequest) ignoreEnded = false;
    }, 1200);
  }

  async function playVideoForEntry(entry, { radioMode }) {
    const request = ++playbackRequest;
    setVisualizerPlaying(false);
    playbackError = false;
    stopCueTimer();
    const preferred = state.sourcePreference;
    const hasFull = Boolean(youtubeVideoId(entry));
    const hasTrailer = Boolean(videoMeta(state.data, entry));
    state.provider = preferred === "spotify" && spotifyTrackId(entry) ? "spotify" : "youtube";
    state.videoSource = preferred === "trailer" && hasTrailer ? "trailer" : hasFull ? "full" : "trailer";
    const yt = selectedYoutube(entry);
    const sp = spotifyTrackId(entry);
    state.radioMode = radioMode;
    if (state.provider !== "spotify" && yt?.embedRestricted) {
      state.provider = "youtube";
      setPlaying(entry.id, { radioMode: false });
      if (ytPlayer && typeof ytPlayer.pauseVideo === "function") ytPlayer.pauseVideo();
      stopCueTimer();
      return;
    }
    if (state.provider === "spotify" && sp) {
      if (ytPlayer && typeof ytPlayer.pauseVideo === "function") ytPlayer.pauseVideo();
      stopCueTimer();
      setPlaying(entry.id, { radioMode: false });
      return;
    }
    state.provider = "youtube";
    if (!yt) {
      if (sp) {
        state.provider = "spotify";
        if (ytPlayer && typeof ytPlayer.pauseVideo === "function") ytPlayer.pauseVideo();
        setPlaying(entry.id, { radioMode: false });
      }
      return;
    }
    setPlaying(entry.id, { radioMode });
    await loadVideo(yt.videoId, yt.start, request);
    syncDock();
  }

  async function playNextVideo() {
    const list = videos();
    if (!list.length) return;
    const entry = currentEntry();
    const currentYt = entry ? selectedYoutube(entry) : null;
    const next = list[nextVideoIndex(currentYt?.videoId)];
    const nextEntry = state.data.entries.find((e) => e.id === next.firstEntryId);
    if (state.sourcePreference === "spotify") state.sourcePreference = "full";
    if (nextEntry) await playVideoForEntry(nextEntry, { radioMode: true });
  }

  async function startRadio() {
    if (state.sourcePreference === "spotify") state.sourcePreference = "full";
    state.provider = "youtube";
    state.radioMode = true;
    if (state.playingId) {
      await playNextVideo();
      return;
    }
    const list = videos();
    const first = list[0] && state.data.entries.find((e) => e.id === list[0].firstEntryId);
    if (first) await playVideoForEntry(first, { radioMode: true });
  }

  async function playEntry(id) {
    const entry = state.data.entries.find((e) => e.id === id);
    if (!entry || !canPlay(entry, state.data)) return;
    const yt = ytSource(entry, state.data, state.sourcePreference);
    const continueRadio = Boolean(yt && !yt.embedRestricted);
    await playVideoForEntry(entry, { radioMode: continueRadio });
  }

  async function setProvider(source) {
    const entry = currentEntry();
    if (!entry) return;
    if (!["full", "trailer", "spotify"].includes(source)) return;
    if (source === "full" && !youtubeVideoId(entry)) return;
    if (source === "trailer" && !videoMeta(state.data, entry)) return;
    if (source === "spotify" && !spotifyTrackId(entry)) return;
    state.sourcePreference = source;
    await playVideoForEntry(entry, { radioMode: source !== "spotify" });
  }

  syncDock();
  return { sync: syncDock, playEntry, startRadio, setProvider, playNextVideo };
}

function bindCatalog(data, state, player) {
  const root = $("#catalog");
  if (!root) return;
  root.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    if (action === "toggle-details") {
      state.expandedId = state.expandedId === id ? null : id;
      render(data, state, { preserveScroll: true });
    } else if (action === "play-entry") {
      player.playEntry(id);
    }
  });
}

const CATALOG_ID_ALIASES = {
  "leak-fuerza-regida-suzuki": "ar-fuerza-regida-suzuki",
  "leak-cardi-b-track-19": "ar-cardi-b-dont-chart",
};

function catalogHashId() {
  const raw = (typeof location !== "undefined" && location.hash ? location.hash : "").replace(/^#/, "");
  if (!raw) return null;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    /* keep raw */
  }
  if (id === "radio" || id.startsWith("tier-")) return null;
  return CATALOG_ID_ALIASES[id] || id;
}

function applyCatalogHash(data, state) {
  const id = catalogHashId();
  if (!id) {
    state.anchorId = null;
    return { startRadio: typeof location !== "undefined" && location.hash === "#radio" };
  }
  const entry = data.entries.find((e) => e.id === id);
  if (!entry) {
    state.anchorId = null;
    return { startRadio: false };
  }
  state.query = "";
  state.tier = "all";
  state.expandedId = id;
  state.anchorId = id;
  return { startRadio: false, scrollTo: id };
}

function scrollToEntry(id) {
  const el = document.getElementById(id);
  if (!el || typeof el.scrollIntoView !== "function") return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
}

function catalogDataUrl() {
  const script = document.querySelector("script[src*='assets/app.js']");
  if (script?.getAttribute("src")) {
    return new URL("../data/entries.json", script.src).href;
  }
  return "data/entries.json";
}

function bindRadio(data, state) {
  const root = $("#radio-stations");
  if (!root) return;
  root.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action='load-station-embed']");
    if (!btn) return;
    const key = btn.dataset.stationKey;
    if (!key) return;
    unloadRadioEmbeds();
    state.loadedStationEmbed = key;
    renderRadio(data, state);
  });
  window.addEventListener("hashchange", () => {
    const slug = (location.hash || "").replace(/^#/, "");
    if (slug) requestAnimationFrame(() => scrollToEntry(slug));
  });
  window.addEventListener("pagehide", () => {
    state.loadedStationEmbed = null;
    unloadRadioEmbeds();
  });
  renderRadio(data, state);
  const slug = (location.hash || "").replace(/^#/, "");
  if (slug) requestAnimationFrame(() => scrollToEntry(slug));
}

async function main() {
  const catalog = $("#catalog");
  const radioRoot = $("#radio-stations");
  const res = await fetch(catalogDataUrl(), { cache: "no-store" });
  if (!res.ok) {
    const message = `<p class="empty">Could not load data/entries.json (${res.status}).</p>`;
    if (catalog) catalog.innerHTML = message;
    if (radioRoot) radioRoot.innerHTML = message;
    return;
  }

  const data = await res.json();
  if (radioRoot) {
    bindRadio(data, { loadedStationEmbed: null, data });
    return;
  }
  if (!catalog) return;
  const state = {
    query: "",
    tier: "all",
    expandedId: null,
    playingId: null,
    provider: "youtube",
    sourcePreference: "full",
    videoSource: "full",
    radioMode: true,
    anchorId: null,
    data,
  };

  const player = playerController(state);

  const search = $("#search");
  if (search) {
    search.addEventListener("input", () => {
      state.query = search.value;
      render(data, state);
      player.sync();
    });
  }

  const header = $(".archive-hero");
  const nav = $(".archive-nav");
  let compactHeader = false;
  const updateHeaderCompactness = () => {
    const next = compactHeader ? window.scrollY > 32 : window.scrollY > 160;
    if (next === compactHeader) return;
    compactHeader = next;
    header?.classList.toggle("is-compact", next);
  };
  window.addEventListener("scroll", updateHeaderCompactness, { passive: true });
  updateHeaderCompactness();
  const updateStickyOffsets = () => {
    const navHeight = window.matchMedia("(max-width: 1100px)").matches ? nav?.getBoundingClientRect().height || 0 : 0;
    document.documentElement.style.setProperty("--sticky-nav-height", `${navHeight}px`);
    document.documentElement.style.setProperty("--sticky-header-height", `${header?.getBoundingClientRect().height || 0}px`);
  };
  const headerObserver = new ResizeObserver(updateStickyOffsets);
  if (header) headerObserver.observe(header);
  if (nav) headerObserver.observe(nav);
  window.addEventListener("resize", updateStickyOffsets);
  updateStickyOffsets();

  document.querySelectorAll(".tier-key").forEach((link) => {
    link.addEventListener("click", () => {
      // Restore searched-out sections before the anchor's default navigation.
      if (state.query) {
        state.query = "";
        if (search) search.value = "";
        render(data, state);
      }
    });
  });

  document.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    if (btn.closest("#catalog")) return;
    const action = btn.dataset.action;
    if (action === "start-radio") player.startRadio();
    if (action === "set-provider") player.setProvider(btn.dataset.source);
  });

  bindCatalog(data, state, player);
  const hashResult = applyCatalogHash(data, state);
  if (search && hashResult.scrollTo) search.value = "";
  render(data, state);
  player.sync();
  if (hashResult.scrollTo) {
    requestAnimationFrame(() => scrollToEntry(hashResult.scrollTo));
  }
  if (hashResult.startRadio) player.startRadio();

  window.addEventListener("hashchange", () => {
    const next = applyCatalogHash(data, state);
    if (search && !state.query) search.value = "";
    render(data, state);
    player.sync();
    if (next.scrollTo) requestAnimationFrame(() => scrollToEntry(next.scrollTo));
    if (next.startRadio) player.startRadio();
  });
}

main();
