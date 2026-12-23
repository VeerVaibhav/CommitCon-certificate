(() => {
  "use strict";

  // Exact rendering constants matching app_core.py for the 2008x1310 CommitCon template
  const TEMPLATE_WIDTH = 2008;
  const TEMPLATE_HEIGHT = 1310;
  const PREVIEW_SCALE = 0.5;
  const NAME_CENTER_X = 1005;
  const NAME_CENTER_Y = 696;
  const NAME_MAX_WIDTH = 1240;
  const DEFAULT_FONT_SIZE = 102;
  const MIN_FONT_SIZE = 32;
  const NAME_TEXT_COLOR = "#FFFFFF";
  const FONT_FAMILY = "ArianaVioleta";
  const TEMPLATE_URL = "./assets/certificate_template.png?v=20261223";
  const FONT_URL = "./assets/arial.ttf?v=20261223";
  const PAGE_SIZE = 12;

  const participants = Array.isArray(window.COMMITCON_PARTICIPANTS)
    ? window.COMMITCON_PARTICIPANTS
    : [];

  const searchForm = document.getElementById("searchForm");
  const searchInput = document.getElementById("searchInput");
  const clearBtn = document.getElementById("clearBtn");
  const statusText = document.getElementById("statusText");
  const resultsHeader = document.getElementById("resultsHeader");
  const resultsCount = document.getElementById("resultsCount");
  const welcomeState = document.getElementById("welcomeState");
  const emptyState = document.getElementById("emptyState");
  const hintState = document.getElementById("hintState");
  const resultsGrid = document.getElementById("resultsGrid");
  const loadMoreWrap = document.getElementById("loadMoreWrap");
  const loadMoreBtn = document.getElementById("loadMoreBtn");
  const lightbox = document.getElementById("lightbox");
  const lightboxImage = document.getElementById("lightboxImage");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxClose = document.getElementById("lightboxClose");
  const lightboxDownload = document.getElementById("lightboxDownload");
  const toast = document.getElementById("toast");

  let templateImagePromise = null;
  let fontReadyPromise = null;
  let currentMatches = [];
  let currentQuery = "";
  let visibleCount = PAGE_SIZE;
  let activeLightboxParticipant = null;
  let toastTimer = null;

  statusText.textContent = `${participants.length} verified participants indexed`;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add("hidden");
    }, 2600);
  }

  function loadTemplateImage() {
    if (!templateImagePromise) {
      templateImagePromise = new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Failed to load certificate template."));
        img.src = TEMPLATE_URL;
      });
    }
    return templateImagePromise;
  }

  function loadCertificateFont() {
    if (!fontReadyPromise) {
      fontReadyPromise = (async () => {
        if (window.FontFace && document.fonts) {
          try {
            const face = new FontFace(FONT_FAMILY, `url("${FONT_URL}")`);
            const loaded = await face.load();
            document.fonts.add(loaded);
          } catch (_) {
            // Fall back to @font-face declaration
          }
          await document.fonts.load(`${DEFAULT_FONT_SIZE}px "${FONT_FAMILY}"`);
          await document.fonts.ready;
        }
      })();
    }
    return fontReadyPromise;
  }

  function normalizeText(value) {
    return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function maskEmail(email, isExactEmailQuery) {
    if (isExactEmailQuery) return email;
    const atIndex = email.indexOf("@");
    if (atIndex === -1) return email;
    const local = email.slice(0, atIndex);
    const domain = email.slice(atIndex + 1);
    if (local.length <= 2) {
      return `${local[0] || "*"}***@${domain}`;
    }
    if (local.length <= 4) {
      return `${local.slice(0, 1)}***${local.slice(-1)}@${domain}`;
    }
    return `${local.slice(0, 2)}***${local.slice(-2)}@${domain}`;
  }

  function sanitizeFilename(name) {
    const safe = String(name || "")
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return `${safe || "participant"}_certificate.png`;
  }

  function fitFontSize(ctx, text) {
    let fontSize = DEFAULT_FONT_SIZE;
    while (fontSize > MIN_FONT_SIZE) {
      ctx.font = `${fontSize}px "${FONT_FAMILY}", Georgia, serif`;
      if (ctx.measureText(text).width <= NAME_MAX_WIDTH) {
        break;
      }
      fontSize -= 2;
    }
    return fontSize;
  }

  async function drawCertificateOnCanvas(canvas, name, scale = 1) {
    const [img] = await Promise.all([loadTemplateImage(), loadCertificateFont()]);
    const displayName = String(name || "").trim();

    canvas.width = Math.round(TEMPLATE_WIDTH * scale);
    canvas.height = Math.round(TEMPLATE_HEIGHT * scale);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);

    const fontSize = fitFontSize(ctx, displayName);
    ctx.font = `${fontSize}px "${FONT_FAMILY}", Georgia, serif`;
    ctx.fillStyle = NAME_TEXT_COLOR;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";

    // Match Pillow's anchor="mm" by centering vertically on actual glyph ink bounds
    const metrics = ctx.measureText(displayName);
    let drawY = NAME_CENTER_Y;
    if (
      typeof metrics.actualBoundingBoxAscent === "number" &&
      typeof metrics.actualBoundingBoxDescent === "number"
    ) {
      drawY =
        NAME_CENTER_Y +
        (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    } else {
      ctx.textBaseline = "middle";
    }

    ctx.fillText(displayName, NAME_CENTER_X, drawY);
    ctx.restore();
    return canvas;
  }

  async function generateFullResBlob(name) {
    const offscreen = document.createElement("canvas");
    await drawCertificateOnCanvas(offscreen, name, 1);
    return new Promise((resolve, reject) => {
      offscreen.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not export PNG. Run the site via a web server (http/https)."));
      }, "image/png");
    });
  }

  async function downloadCertificate(participant, buttonEl) {
    const originalHtml = buttonEl ? buttonEl.innerHTML : "";
    if (buttonEl) {
      buttonEl.disabled = true;
      buttonEl.textContent = "Preparing PNG...";
    }
    try {
      const blob = await generateFullResBlob(participant.name);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = sanitizeFilename(participant.name);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`Downloaded ${sanitizeFilename(participant.name)}`);
    } catch (err) {
      console.error(err);
      showToast(err.message || "Download failed. Please serve via HTTP.");
    } finally {
      if (buttonEl) {
        buttonEl.disabled = false;
        buttonEl.innerHTML = originalHtml;
      }
    }
  }

  async function openLightbox(participant) {
    activeLightboxParticipant = participant;
    lightboxCaption.textContent = participant.name;
    lightboxImage.src = "";
    lightbox.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    try {
      const blob = await generateFullResBlob(participant.name);
      if (activeLightboxParticipant === participant) {
        if (lightboxImage.dataset.blobUrl) {
          URL.revokeObjectURL(lightboxImage.dataset.blobUrl);
        }
        const url = URL.createObjectURL(blob);
        lightboxImage.dataset.blobUrl = url;
        lightboxImage.src = url;
      }
    } catch (err) {
      showToast(err.message || "Preview failed.");
      closeLightbox();
    }
  }

  function closeLightbox() {
    lightbox.classList.add("hidden");
    document.body.style.overflow = "";
    activeLightboxParticipant = null;
  }

  function findMatches(query) {
    const q = normalizeText(query);
    if (q.length < 2) return [];

    const exactEmail = [];
    const exactName = [];
    const startsWith = [];
    const partial = [];

    for (const p of participants) {
      const nameNorm = normalizeText(p.name);
      const emailNorm = normalizeText(p.email);
      if (emailNorm === q) {
        exactEmail.push(p);
      } else if (nameNorm === q) {
        exactName.push(p);
      } else if (nameNorm.startsWith(q) || emailNorm.startsWith(q)) {
        startsWith.push(p);
      } else if (nameNorm.includes(q) || emailNorm.includes(q)) {
        partial.push(p);
      }
    }

    return [...exactEmail, ...exactName, ...startsWith, ...partial];
  }

  function buildDownloadIcon() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"></path><path d="m7 10 5 5 5-5"></path><path d="M5 21h14"></path></svg>`;
  }

  function buildExpandIcon() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"></path><path d="M9 21H3v-6"></path><path d="m21 3-7 7"></path><path d="m3 21 7-7"></path></svg>`;
  }

  function createCertificateCard(participant, isExactEmailQuery, scale) {
    const card = document.createElement("article");
    card.className = "cert-card";

    const canvasWrap = document.createElement("div");
    canvasWrap.className = "cert-canvas-wrap";
    canvasWrap.title = "Click to view full resolution";

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", `Certificate for ${participant.name}`);
    canvasWrap.appendChild(canvas);
    canvasWrap.addEventListener("click", () => openLightbox(participant));

    drawCertificateOnCanvas(canvas, participant.name, scale).catch((err) => {
      console.error("Render error:", err);
    });

    const footer = document.createElement("div");
    footer.className = "cert-footer";

    const info = document.createElement("div");
    info.className = "cert-info";

    const nameEl = document.createElement("h3");
    nameEl.className = "cert-name";
    nameEl.textContent = participant.name;

    const emailEl = document.createElement("p");
    emailEl.className = "cert-email";
    emailEl.textContent = maskEmail(participant.email, isExactEmailQuery);

    const badge = document.createElement("span");
    badge.className = "badge-verified";
    badge.textContent = "Verified Participant";
    emailEl.appendChild(badge);

    info.appendChild(nameEl);
    info.appendChild(emailEl);

    const actions = document.createElement("div");
    actions.className = "cert-actions";

    const previewBtn = document.createElement("button");
    previewBtn.type = "button";
    previewBtn.className = "btn btn-secondary";
    previewBtn.innerHTML = `${buildExpandIcon()}<span>Preview</span>`;
    previewBtn.addEventListener("click", () => openLightbox(participant));

    const downloadBtn = document.createElement("button");
    downloadBtn.type = "button";
    downloadBtn.className = "btn btn-primary";
    downloadBtn.innerHTML = `${buildDownloadIcon()}<span>Download PNG</span>`;
    downloadBtn.addEventListener("click", () => downloadCertificate(participant, downloadBtn));

    actions.appendChild(previewBtn);
    actions.appendChild(downloadBtn);

    footer.appendChild(info);
    footer.appendChild(actions);

    card.appendChild(canvasWrap);
    card.appendChild(footer);
    return card;
  }

  function renderResults(resetPagination = true) {
    const raw = searchInput.value;
    const q = normalizeText(raw);
    clearBtn.classList.toggle("hidden", raw.length === 0);

    if (resetPagination) {
      visibleCount = PAGE_SIZE;
    }

    currentQuery = q;
    resultsGrid.innerHTML = "";
    welcomeState.classList.add("hidden");
    emptyState.classList.add("hidden");
    hintState.classList.add("hidden");
    resultsHeader.classList.add("hidden");
    loadMoreWrap.classList.add("hidden");

    if (q.length === 0) {
      welcomeState.classList.remove("hidden");
      return;
    }

    if (q.length === 1) {
      hintState.classList.remove("hidden");
      return;
    }

    currentMatches = findMatches(raw);
    if (currentMatches.length === 0) {
      emptyState.classList.remove("hidden");
      return;
    }

    const slice = currentMatches.slice(0, visibleCount);
    const isSingle = currentMatches.length === 1;
    const scale = isSingle ? 0.65 : PREVIEW_SCALE;

    resultsHeader.classList.remove("hidden");
    resultsCount.textContent = isSingle
      ? "1 matching certificate found"
      : `Showing ${slice.length} of ${currentMatches.length} matching certificates`;

    resultsGrid.classList.toggle("multi", !isSingle);

    for (const participant of slice) {
      const isExactEmail = normalizeText(participant.email) === q;
      resultsGrid.appendChild(createCertificateCard(participant, isExactEmail, scale));
    }

    if (currentMatches.length > visibleCount) {
      loadMoreWrap.classList.remove("hidden");
      const remaining = currentMatches.length - visibleCount;
      loadMoreBtn.textContent = `Show More (${remaining} remaining)`;
    }
  }

  searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    renderResults(true);
  });

  let debounceId = null;
  searchInput.addEventListener("input", () => {
    clearTimeout(debounceId);
    debounceId = setTimeout(() => renderResults(true), 120);
  });

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    renderResults(true);
    searchInput.focus();
  });

  loadMoreBtn.addEventListener("click", () => {
    visibleCount += PAGE_SIZE;
    renderResults(false);
  });

  lightboxClose.addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", (e) => {
    if (e.target.dataset && e.target.dataset.close === "true") {
      closeLightbox();
    }
  });
  lightboxDownload.addEventListener("click", () => {
    if (activeLightboxParticipant) {
      downloadCertificate(activeLightboxParticipant, lightboxDownload);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !lightbox.classList.contains("hidden")) {
      closeLightbox();
    }
  });

  // Support deep link ?q=name_or_email
  const params = new URLSearchParams(window.location.search);
  const initialQ = params.get("q");
  if (initialQ) {
    searchInput.value = initialQ;
    renderResults(true);
  }

  // Preload template & font silently so the first search renders instantaneously
  loadTemplateImage().catch(() => {});
  loadCertificateFont().catch(() => {});
})();
