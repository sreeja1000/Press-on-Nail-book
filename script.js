const BOOK_OWNER = "Sreeja";

// Names and notes come from nails.json; escaping keeps an apostrophe or "<"
// in a note from breaking the page markup.
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function formatDate(isoDate) {
  // "T00:00" makes the date parse as local time; without it, "2026-08-01"
  // is read as UTC and can display as the previous day.
  const date = new Date(`${isoDate}T00:00`);
  if (Number.isNaN(date.getTime())) return "Date unknown";
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function photoPage(set, index) {
  return `
    <div class="page photo-page">
      <a href="${escapeHtml(set.photo)}" class="glightbox" data-gallery="nails"
         data-title="${escapeHtml(set.name)}" data-description="${escapeHtml(set.notes)}">
        <img src="${escapeHtml(set.photo)}" alt="${escapeHtml(set.alt || set.name)}" loading="lazy">
      </a>
      <span class="set-number">Set ${index + 1}</span>
    </div>`;
}

function infoPage(set) {
  const swatches = (set.colors || [])
    .map((color) => `<span style="background:${escapeHtml(color)}"></span>`)
    .join("");
  const notes = set.notes ? `<p class="notes">${escapeHtml(set.notes)}</p>` : "";
  return `
    <div class="page info-page">
      <h2>${escapeHtml(set.name)}</h2>
      <p class="date">${formatDate(set.date)}</p>
      <div class="swatches" aria-hidden="true">${swatches}</div>
      <dl>
        <dt>Shape</dt><dd>${escapeHtml(set.shape)}</dd>
        <dt>Length</dt><dd>${escapeHtml(set.length)}</dd>
        <dt>Products</dt><dd>${escapeHtml(set.products)}</dd>
      </dl>
      ${notes}
    </div>`;
}

// data-density="hard" makes the covers stiff like cardboard while inner pages bend.
function coverPage(sets) {
  // Color the cover nails from the first and latest sets so the cover shows the progression.
  const coverColors = [...sets[0].colors, ...sets[sets.length - 1].colors].slice(0, 5);
  const nails = coverColors.map((color) => `<span style="--c:${escapeHtml(color)}"></span>`).join("");
  return `
    <div class="page cover" data-density="hard">
      <div class="cover-inner">
        <div class="cover-nails" aria-hidden="true">${nails}</div>
        <h1>The Nail Book</h1>
        <p>${sets.length} sets, in order, by ${escapeHtml(BOOK_OWNER)}</p>
      </div>
    </div>`;
}

const BACK_COVER = `
  <div class="page cover" data-density="hard">
    <div class="cover-inner"><p>More sets coming soon.</p></div>
  </div>`;

function showMessage(container, text) {
  container.innerHTML = `<p class="message">${escapeHtml(text)}</p>`;
}

async function loadSets() {
  const response = await fetch("nails.json");
  if (!response.ok) throw new Error(`nails.json returned ${response.status}`);
  const sets = await response.json();
  if (!Array.isArray(sets) || sets.length === 0) throw new Error("nails.json has no sets");
  // Oldest first, so flipping forward through the book shows progress over time.
  return sets.sort((a, b) => new Date(a.date) - new Date(b.date));
}

// Each set is two pages and the covers are one each, so the page count is
// always even and the back cover never ends up as a lone page next to a blank one.
function buildPagesHtml(sets) {
  const setPages = sets.map((set, index) => photoPage(set, index) + infoPage(set));
  return coverPage(sets) + setPages.join("") + BACK_COVER;
}

// The book shows two pages at once, so "page 6 of 8" is less useful than "spread 4 of 4".
function counterText(pageIndex, pageCount) {
  const spreadCount = pageCount / 2;
  const spread = Math.min(Math.ceil(pageIndex / 2) + 1, spreadCount); // back cover shares the last spread number
  return `${spread} / ${spreadCount}`;
}

function setUpControls(pageFlip) {
  const counter = document.getElementById("counter");
  const updateCounter = () => {
    counter.textContent = counterText(pageFlip.getCurrentPageIndex(), pageFlip.getPageCount());
  };
  updateCounter();
  pageFlip.on("flip", updateCounter);

  document.getElementById("prev").addEventListener("click", () => pageFlip.flipPrev());
  document.getElementById("next").addEventListener("click", () => pageFlip.flipNext());
  document.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") pageFlip.flipPrev();
    if (event.key === "ArrowRight") pageFlip.flipNext();
  });
}

function setUpFlipbook(book) {
  const pageFlip = new St.PageFlip(book, {
    width: 440, height: 620,       // base size; only the ratio matters because of "stretch"
    size: "stretch",               // fill #book so the layout follows the CSS, not fixed pixels
    minWidth: 260, maxWidth: 520,
    minHeight: 380, maxHeight: 740,
    showCover: true,               // cover is a single right-hand page, not half a spread
    usePortrait: false,            // always show two-page spreads; a one-page phone layout is a planned feature
    maxShadowOpacity: 0.4,
    clickEventForward: true,       // lets a tap reach the photo link instead of being eaten as a page-flip click
  });
  pageFlip.loadFromHTML(book.querySelectorAll(".page"));
  return pageFlip;
}

async function init() {
  const book = document.getElementById("book");

  if (typeof St === "undefined" || typeof GLightbox === "undefined") {
    showMessage(book, "A library failed to load. Check your internet connection and reload.");
    return;
  }

  let sets;
  try {
    sets = await loadSets();
  } catch (error) {
    // fetch() is blocked on file:// pages, which is the most common cause while developing.
    showMessage(book, "Couldn't load nails.json. If you opened index.html directly, run a local server (python3 -m http.server) instead.");
    console.error(error);
    return;
  }

  book.innerHTML = buildPagesHtml(sets);
  const pageFlip = setUpFlipbook(book);
  setUpControls(pageFlip);

  // Must run after loadFromHTML: StPageFlip rearranges the page elements, and the
  // lightbox should attach to the links in their final positions.
  GLightbox({ selector: ".glightbox" });
}

init();
