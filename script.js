// Keep the brand header, the mobile menu and the contact dock in sync.
const header = document.querySelector(".site-header");
const menuButton = header.querySelector(".mobile-menu-button");
const menu = header.querySelector(".global-nav");
const phoneLayout = window.matchMedia("(max-width:640px)");
const dock = document.querySelector(".visit-dock");
const footerActions = document.querySelector(".visit-footer .visit-actions");
const cover = document.querySelector(".visit-hero");
const inquiry = document.getElementById("contact");
let formInView = false;

// Some touch browsers apply :active only after the finger has lifted.
let currentPress;
function clearPress() {
  currentPress?.element.removeAttribute("data-pressed");
  currentPress = null;
}
document.addEventListener("pointerdown", event => {
  if (!phoneLayout.matches || !event.isPrimary || event.button !== 0) return;
  const element = event.target.closest("a[href], button:enabled, .contact-methods label");
  if (!element) return;
  clearPress();
  currentPress = { element, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  element.setAttribute("data-pressed", "");
}, { passive: true });
window.addEventListener("pointermove", event => {
  if (currentPress?.pointerId !== event.pointerId) return;
  if (Math.hypot(event.clientX - currentPress.x, event.clientY - currentPress.y) > 10) clearPress();
}, { passive: true });
function finishPress(event) {
  if (currentPress?.pointerId === event.pointerId) clearPress();
}
window.addEventListener("pointerup", finishPress, true);
window.addEventListener("pointercancel", finishPress, true);
window.addEventListener("blur", clearPress);
window.addEventListener("pagehide", clearPress);

// Crop only the foreground person. The worksite continues behind the price cards.
const portraitLayer = cover.querySelector(".visit-cover-portrait");
const heroPrices = cover.querySelector(".hero-bottom");
function alignPortraitWithPrices() {
  const bottomCrop = Math.max(0, portraitLayer.getBoundingClientRect().bottom - heroPrices.getBoundingClientRect().top);
  const value = bottomCrop + "px";
  if (portraitLayer.style.getPropertyValue("--portrait-bottom-crop") !== value) {
    portraitLayer.style.setProperty("--portrait-bottom-crop", value);
  }
}
const heroLayout = new ResizeObserver(alignPortraitWithPrices);
[cover, heroPrices, cover.querySelector(".visit-cover-copy")].forEach(element => heroLayout.observe(element));

function syncDock() {
  if (window.scrollY <= 0 || formInView || header.classList.contains("is-menu-open")) {
    if (!dock.hidden) dock.hidden = true;
    return;
  }
  const headerBottom = header.getBoundingClientRect().bottom;
  if (cover.getBoundingClientRect().bottom > headerBottom) {
    if (!dock.hidden) dock.hidden = true;
    return;
  }
  const footerBounds = footerActions?.getBoundingClientRect();
  const footerContactVisible = !!footerBounds && footerBounds.top >= headerBottom
    && footerBounds.bottom <= document.documentElement.clientHeight - dock.offsetHeight;
  if (dock.hidden !== footerContactVisible) dock.hidden = footerContactVisible;
}
let viewportFrame = 0;
function onScroll() {
  viewportFrame = 0;
  header.classList.toggle("is-scrolled", window.scrollY > 40);
  syncDock();
}
function scheduleViewportUpdate() {
  if (!viewportFrame) viewportFrame = requestAnimationFrame(onScroll);
}
function measureHeader() {
  const height = header.getBoundingClientRect().height + "px";
  document.documentElement.style.setProperty("--visit-header-height", height);
  if (!header.classList.contains("is-scrolled")) {
    document.documentElement.style.setProperty("--visit-header-start", height);
  }
  syncDock();
}
menu.id = menu.id || "global-nav";
menuButton.setAttribute("aria-controls", menu.id);
function setMenu(open) {
  header.classList.toggle("is-menu-open", open);
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "メニューを閉じる" : "メニューを開く");
  if (phoneLayout.matches) menu.setAttribute("aria-hidden", String(!open));
  else menu.removeAttribute("aria-hidden");
  syncDock();
}
setMenu(false);
scheduleViewportUpdate();
new ResizeObserver(measureHeader).observe(header);
window.addEventListener("scroll", scheduleViewportUpdate, {passive: true});
window.addEventListener("resize", scheduleViewportUpdate);
phoneLayout.addEventListener("change", () => setMenu(false));
menuButton.addEventListener("click", () => setMenu(!header.classList.contains("is-menu-open")));
document.addEventListener("click", event => {
  if (header.classList.contains("is-menu-open") && (!header.contains(event.target) || event.target.closest(".global-nav a, .header-form"))) {
    setMenu(false);
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && header.classList.contains("is-menu-open")) {
    setMenu(false);
    menuButton.focus();
  }
});
const formObserver = new IntersectionObserver(([entry]) => {
  formInView = entry.isIntersecting;
  syncDock();
}, { rootMargin: "-8% 0px -6% 0px" });
formObserver.observe(inquiry);
document.querySelectorAll('a[href="#contact"]').forEach(link => {
  link.addEventListener("click", event => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      inquiry.focus({preventScroll: true});
    }
  });
});

const faqSelector = "#faq .faq-rows > details";
const faqQuestions = [...document.querySelectorAll(faqSelector)];
if (faqQuestions.length) {
  function linkedQuestion() {
    const target = document.getElementById(location.hash.slice(1)) || document.querySelector(":target");
    return target?.closest(faqSelector);
  }
  const openQuestions = {
    mobile: new Set([linkedQuestion() || faqQuestions[0]]),
    desktop: new Set(faqQuestions.filter(question => question.open)),
  };
  let layout = phoneLayout.matches ? "mobile" : "desktop";
  function restoreFaqLayout() {
    faqQuestions.forEach(question => { question.open = openQuestions[layout].has(question); });
  }
  restoreFaqLayout();
  phoneLayout.addEventListener("change", ({matches}) => {
    openQuestions[layout] = new Set(faqQuestions.filter(question => question.open));
    layout = matches ? "mobile" : "desktop";
    restoreFaqLayout();
  });
  window.addEventListener("hashchange", () => {
    const question = linkedQuestion();
    if (!question) return;
    question.open = true;
    openQuestions.mobile.add(question);
    openQuestions.desktop.add(question);
  });
}

// Buttons and arrow keys share the same scroll position as native touch gestures.
const caseTrack = document.getElementById("case-track");
if (caseTrack && caseTrack.children.length > 1) {
  const slides = [...caseTrack.children];
  const gallery = caseTrack.closest(".case-gallery");
  const controls = gallery.querySelector(".case-controls");
  const previous = controls.querySelector("[data-case-prev]");
  const next = controls.querySelector("[data-case-next]");
  const status = controls.querySelector(".case-status");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion:reduce)");
  let active = 0;

  function distanceFromCenter(slide, track) {
    const card = slide.getBoundingClientRect();
    return card.left + card.width / 2 - track.left - track.width / 2;
  }
  function showActiveSlide(index) {
    active = index;
    previous.disabled = active === 0;
    next.disabled = active === slides.length - 1;
    const title = slides[active].querySelector("h3")?.textContent || "相談例";
    const message = slides.length + "件中" + (active + 1) + "件目、" + title;
    if (status.textContent !== message) status.textContent = message;
  }
  function syncGallery() {
    const track = caseTrack.getBoundingClientRect();
    const distances = slides.map(slide => Math.abs(distanceFromCenter(slide, track)));
    showActiveSlide(distances.indexOf(Math.min(...distances)));
  }
  function goTo(index) {
    const slide = slides[Math.max(0, Math.min(slides.length - 1, index))];
    caseTrack.scrollTo({
      left: caseTrack.scrollLeft + distanceFromCenter(slide, caseTrack.getBoundingClientRect()),
      behavior: reducedMotion.matches ? "instant" : "smooth"
    });
  }
  previous.addEventListener("click", () => goTo(active - 1));
  next.addEventListener("click", () => goTo(active + 1));
  gallery.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      goTo(active + (event.key === "ArrowRight" ? 1 : -1));
    }
  });
  caseTrack.addEventListener("scroll", syncGallery, {passive: true});
  const galleryObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    galleryObserver.disconnect();
    new ResizeObserver(syncGallery).observe(caseTrack);
  }, { rootMargin: "600px" });
  galleryObserver.observe(caseTrack);
  controls.hidden = false;
  showActiveSlide(0);
}

const consultationContextStorageKey = "ASBESTOS_CONSULTATION_CONTEXT_V1";
const consultationDiagnosticStorageKey = "ASBESTOS_CHECK_HANDOFF_V1";
const consultationContextMaxAge = 30 * 60 * 1000;
const consultationAllowedIntents = new Set([
  "survey", "cost", "procedure", "construction", "contractor", "local",
  "default", "check", "general"
]);
const consultationAllowedCtaLocations = new Set([
  "article-early", "article-follow-desktop", "article-follow-floating",
  "article-end", "footer", "prefecture", "prefecture-early", "municipality", "check-result",
  "page-end", "other"
]);
const consultationSafeSlug = (value) => (
  typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,95}$/.test(value)
    ? value
    : ""
);
const consultationSafePath = (value) => (
  typeof value === "string" && /^\/asbestos\/(?:[a-z0-9-]+\/)*$/i.test(value)
    ? value
    : ""
);
const consultationSourceForPath = (value) => {
  const sourcePath = consultationSafePath(value);
  if (!sourcePath) return null;
  const segments = sourcePath.split("/").filter(Boolean);
  if (segments[0] !== "asbestos" || segments.length > 4) return null;

  if (segments.length === 1) return { sourcePath, content: "home" };
  if (segments[1] === "column") {
    if (segments.length === 2) return { sourcePath, content: "column" };
    if (segments[2] === "category" && segments.length === 4) {
      return { sourcePath, content: consultationSafeSlug(`category-${segments[3]}`) };
    }
    if (segments.length === 3) return { sourcePath, content: consultationSafeSlug(segments[2]) };
    return null;
  }
  if (segments[1] === "area") {
    if (segments.length === 2) return { sourcePath, content: "area" };
    if (segments.length === 3) return { sourcePath, content: consultationSafeSlug(`area-${segments[2]}`) };
    if (segments.length === 4) return { sourcePath, content: consultationSafeSlug(`area-${segments[2]}-${segments[3]}`) };
    return null;
  }
  if (segments.length === 2 && ["faq", "check"].includes(segments[1])) {
    return { sourcePath, content: segments[1] };
  }
  return null;
};
const clearSessionValue = (key) => {
  try {
    window.sessionStorage.removeItem(key);
  } catch (_error) {
    // Storage can be unavailable in privacy-restricted browser contexts.
  }
};
const validateConsultationContext = (value) => {
  if (!value || value.src !== "asbestos_navi") return null;
  const content = consultationSafeSlug(value.content);
  const source = consultationSourceForPath(value.sourcePath);
  if (!content || !consultationAllowedIntents.has(value.intent)
    || !consultationAllowedCtaLocations.has(value.cta)
    || !source || source.content !== content) return null;
  return {
    src: "asbestos_navi",
    content,
    intent: value.intent,
    cta: value.cta,
    sourcePath: source.sourcePath
  };
};
const readConsultationContext = () => {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = validateConsultationContext({
      src: params.get("src"),
      content: params.get("content"),
      intent: params.get("intent"),
      cta: params.get("cta"),
      sourcePath: params.get("path")
    });
    if (fromQuery) return fromQuery;
  } catch (_error) {
    // A malformed query must never be copied into the form.
  }

  try {
    const raw = window.sessionStorage.getItem(consultationContextStorageKey);
    if (!raw || raw.length > 2048) {
      if (raw) clearSessionValue(consultationContextStorageKey);
      return null;
    }
    const stored = JSON.parse(raw);
    const now = Date.now();
    if (stored?.version !== 1 || !Number.isFinite(stored.createdAt)
      || stored.createdAt > now + 60 * 1000
      || now - stored.createdAt > consultationContextMaxAge) {
      clearSessionValue(consultationContextStorageKey);
      return null;
    }
    const context = validateConsultationContext(stored);
    if (!context) clearSessionValue(consultationContextStorageKey);
    return context;
  } catch (_error) {
    clearSessionValue(consultationContextStorageKey);
    return null;
  }
};

const contactForm = document.querySelector(".contact-form");
const allowNaviMessagePrefill = contactForm?.dataset.naviMessagePrefill === "on";
const consultationContext = readConsultationContext();
if (consultationContext) {
  window.setTimeout(
    () => clearSessionValue(consultationContextStorageKey),
    consultationContextMaxAge + 1000
  );
}

if (contactForm) {
  const submitButton = contactForm.querySelector('button[type="submit"]');
  const defaultButtonText = submitButton ? submitButton.textContent : "";
  const verificationError = contactForm.querySelector(".form-verification-error");
  const telInput = contactForm.querySelector('input[name="tel"]');
  const emailInput = contactForm.querySelector('input[name="email"]');
  const telStatus = contactForm.querySelector('[data-contact-field="tel"] [data-required-status]');
  const emailStatus = contactForm.querySelector('[data-contact-field="email"] [data-required-status]');
  const contactMethodInputs = [...contactForm.querySelectorAll('input[name="contact_method"]')];
  let isSubmitting = false;

  const setRequiredStatus = (input, statusNode, required, label, optional = false) => {
    if (!input || !statusNode) return;
    input.required = required;
    input.setAttribute("aria-required", String(required));
    if (statusNode.textContent !== label) statusNode.textContent = label;
    statusNode.classList.toggle("optional", optional);
  };

  // Move the same controls so typed values, labels, and form names stay intact.
  const primary = contactForm.querySelector("[data-contact-primary]");
  const extras = contactForm.querySelector(".contact-extras");
  const extraFields = extras?.querySelector(".contact-extras-fields");
  const telField = telInput?.closest("[data-contact-field]");
  const emailField = emailInput?.closest("[data-contact-field]");
  const arrangeContactFields = (method) => {
    if (!primary || !extraFields || !telField || !emailField) return;
    const secondary = method === "電話" ? emailField : method === "メール" ? telField : null;
    if (secondary && secondary.parentElement === primary) {
      // A previously entered number or address must stay visible when switching methods.
      const input = secondary.querySelector("input");
      if (!input.value && document.activeElement !== input) extraFields.append(secondary);
    }
    if (secondary !== telField && telField.parentElement !== primary) primary.prepend(telField);
    if (secondary !== emailField && emailField.parentElement !== primary) primary.append(emailField);
  };
  extras?.addEventListener("invalid", () => { extras.open = true; }, true);

  const syncContactRequirements = () => {
    if (!telInput || !emailInput) return;
    const method = contactMethodInputs.find((input) => input.checked)?.value || "";
    arrangeContactFields(method);
    telInput.setCustomValidity("");
    emailInput.setCustomValidity("");

    if (method === "電話") {
      setRequiredStatus(telInput, telStatus, true, "必須");
      setRequiredStatus(emailInput, emailStatus, false, "任意", true);
      return;
    }
    if (method === "メール") {
      setRequiredStatus(telInput, telStatus, false, "任意", true);
      setRequiredStatus(emailInput, emailStatus, true, "必須");
      return;
    }
    setRequiredStatus(telInput, telStatus, false, "どちらか必須");
    setRequiredStatus(emailInput, emailStatus, false, "どちらか必須");
    if (method === "どちらでも可" && !telInput.value.trim() && !emailInput.value.trim()) {
      telInput.setCustomValidity("電話番号またはメールアドレスのどちらか一方をご入力ください。");
    }
  };

  contactMethodInputs.forEach((input) => input.addEventListener("change", syncContactRequirements));
  for (const input of [telInput, emailInput]) {
    input?.addEventListener("input", syncContactRequirements);
    input?.addEventListener("change", syncContactRequirements);
  }
  // The browser resets/restores control values after dispatching these events.
  const syncRestoredContact = () => window.setTimeout(syncContactRequirements, 0);
  contactForm.addEventListener("reset", () => {
    if (extras) extras.open = false;
    syncRestoredContact();
  });
  window.addEventListener("pageshow", syncRestoredContact);
  syncContactRequirements();

  if (consultationContext) {
    const hiddenValues = {
      lead_source: consultationContext.src,
      lead_content: consultationContext.content,
      lead_intent: consultationContext.intent,
      lead_cta: consultationContext.cta,
      lead_source_path: consultationContext.sourcePath
    };
    Object.entries(hiddenValues).forEach(([name, value]) => {
      const field = contactForm.querySelector(`input[type="hidden"][name="${name}"]`);
      if (field) field.value = value || "";
    });
  }

  const showVerificationError = (message) => {
    if (!verificationError) return;
    verificationError.textContent = message;
    verificationError.hidden = false;
    verificationError.focus();
  };

  const resetVerification = () => {
    // Tokens are single-use. Keep the enquiry fields, but require a fresh challenge on retry.
    try {
      if (typeof window.grecaptcha?.reset === "function") window.grecaptcha.reset();
    } catch {
      // A blocked or unloaded Google widget must not prevent restoring the submit button.
    }
    contactForm.querySelectorAll('[name="g-recaptcha-response"]').forEach((field) => {
      field.value = "";
    });
  };

  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    contactForm.classList.remove("is-sent", "is-error");
    if (verificationError) verificationError.hidden = true;
    syncContactRequirements();

    if (!contactForm.checkValidity()) {
      contactForm.reportValidity();
      return;
    }

    const formData = new FormData(contactForm);
    // This is only a UX check. Netlify must also validate the token server-side.
    if (!String(formData.get("g-recaptcha-response") || "").trim()) {
      const widgetLoaded = !!contactForm.querySelector('.form-verification-widget iframe');
      showVerificationError(widgetLoaded
        ? "「私はロボットではありません」にチェックしてください。認証の有効期限が切れた場合は、もう一度チェックしてください。"
        : "認証を読み込めませんでした。通信環境や広告ブロック設定をご確認のうえページを再読み込みするか、お電話にてお問い合わせください。");
      return;
    }

    isSubmitting = true;
    contactForm.setAttribute("aria-busy", "true");
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "送信中...";
    }

    try {
      const response = await fetch("/", {
        method: "POST",
        // Netlify redirects rejected CAPTCHA submissions back to the form.
        // Do not follow that redirect and mistake the resulting HTML 200 for success.
        redirect: "error",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(formData).toString(),
      });

      if (!response.ok) {
        throw new Error(`Form submission failed: ${response.status}`);
      }

      contactForm.reset();
      syncContactRequirements();
      contactForm.classList.add("is-sent");
      try {
        contactForm.dispatchEvent(new CustomEvent("sakurai:consultation-result", {
          bubbles: true,
          detail: { status: "success" }
        }));
      } catch {
        // Optional analytics must not change the successful submission state.
      }
    } catch (error) {
      console.error(error);
      contactForm.classList.add("is-error");
      try {
        contactForm.dispatchEvent(new CustomEvent("sakurai:consultation-result", {
          bubbles: true,
          detail: { status: "failure" }
        }));
      } catch {
        // Optional analytics must not interrupt error recovery.
      }
    } finally {
      resetVerification();
      isSubmitting = false;
      contactForm.removeAttribute("aria-busy");
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = defaultButtonText;
      }
    }
  });

  contactForm.addEventListener("sakurai:consultation-result", (event) => {
    if (event.detail?.status !== "success") return;
    clearSessionValue(consultationContextStorageKey);
    clearSessionValue(consultationDiagnosticStorageKey);
  });
}

// Carry a short-lived assessment summary from /asbestos/check/ into the
// inquiry form. sessionStorage keeps the handoff in the current tab only.
(() => {
  const storageKey = consultationDiagnosticStorageKey;
  if (!allowNaviMessagePrefill) {
    clearSessionValue(storageKey);
    return;
  }
  const maxRawLength = 8192;
  const maxAgeMilliseconds = 10 * 60 * 1000;
  const allowedSimilarity = new Set(["低", "中", "高", "判定不能"]);
  const allowedConfidence = new Set(["低", "中", "高"]);
  const inputLabels = {
    constructionYear: "建築年・施工年",
    renovationYear: "改修年",
    location: "撮影部位・建材種類",
    environment: "屋内・屋外",
    workPlan: "工事予定",
    productInfo: "メーカー・製品情報"
  };

  const isRecord = (value) => (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );

  const normalizeSingleLine = (value, maxLength) => {
    if (typeof value !== "string") return "";

    return value
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLength);
  };

  let handoff = null;
  let handoffCreatedAt = 0;

  try {
    const raw = window.sessionStorage.getItem(storageKey);

    if (!raw || raw.length > maxRawLength) {
      if (raw) clearSessionValue(storageKey);
      return;
    }

    const parsed = JSON.parse(raw);
    const now = Date.now();

    if (
      !isRecord(parsed) ||
      parsed.version !== 1 ||
      parsed.source !== "asbestos-check" ||
      !Number.isFinite(parsed.createdAt) ||
      parsed.createdAt > now + 60 * 1000 ||
      now - parsed.createdAt > maxAgeMilliseconds ||
      !isRecord(parsed.result)
    ) {
      clearSessionValue(storageKey);
      return;
    }

    const recommendationScore = parsed.result.recommendationScore;
    const similarity = parsed.result.similarity;
    const confidence = parsed.result.confidence;
    const isScoreValid = (
      recommendationScore === null ||
      (
        Number.isInteger(recommendationScore) &&
        recommendationScore >= 1 &&
        recommendationScore <= 5
      )
    );

    if (
      !isScoreValid ||
      !allowedSimilarity.has(similarity) ||
      !allowedConfidence.has(confidence)
    ) {
      clearSessionValue(storageKey);
      return;
    }

    handoffCreatedAt = parsed.createdAt;
    handoff = {
      recommendationScore,
      similarity,
      confidence,
      summary: normalizeSingleLine(parsed.result.summary, 160),
      inputs: isRecord(parsed.inputs) ? parsed.inputs : {}
    };
  } catch (_error) {
    handoff = null;
    clearSessionValue(storageKey);
  }

  if (!handoff || !contactForm) return;
  window.setTimeout(() => clearSessionValue(storageKey), Math.max(
    1000,
    maxAgeMilliseconds - (Date.now() - handoffCreatedAt) + 1000
  ));

  const messageField = contactForm.querySelector("textarea[name='message']");
  if (!messageField) return;

  const scoreText = handoff.recommendationScore === null
    ? "判定不能"
    : [
      ...Array(handoff.recommendationScore).fill("⚠"),
      ...Array(5 - handoff.recommendationScore).fill("△")
    ].join(" ");

  const summaryLines = [
    "【アスベスト調査推奨度チェック結果】",
    `調査推奨度：${scoreText}`,
    `画像上の類似度：${handoff.similarity}`,
    `判定の確信度：${handoff.confidence}`
  ];

  if (handoff.summary) {
    summaryLines.push("", handoff.summary);
  }

  const suppliedInputs = Object.entries(inputLabels)
    .map(([key, label]) => {
      const value = normalizeSingleLine(handoff.inputs[key], 120);
      return value && value !== "わからない" ? `${label}：${value}` : "";
    })
    .filter(Boolean);

  if (suppliedInputs.length > 0) {
    summaryLines.push("", "【入力情報】", ...suppliedInputs);
  }

  summaryLines.push("", "※写真は問い合わせフォームへ引き継がれていません。");

  const assessmentSummary = summaryLines.join("\n");
  const existingMessage = messageField.value.trim();
  messageField.value = existingMessage
    ? `${assessmentSummary}\n\n${existingMessage}`
    : assessmentSummary;
  messageField.dispatchEvent(new Event("input", { bubbles:true }));

  const moveToForm = () => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    window.history.replaceState(null, "", "#contact");
    contactForm.scrollIntoView({ block: "start", behavior: prefersReducedMotion ? "instant" : "smooth" });

    window.requestAnimationFrame(() => {
      try {
        messageField.focus({ preventScroll:true });
      } catch (_error) {
        messageField.focus();
      }
    });
  };

  if (document.readyState === "complete") {
    window.requestAnimationFrame(moveToForm);
  } else {
    window.addEventListener("load", () => {
      window.requestAnimationFrame(moveToForm);
    }, { once:true });
  }
})();

// Use only an allow-listed topic to provide a short, editable starting point.
// The article slug remains in hidden attribution fields and is never rendered.
(() => {
  if (!allowNaviMessagePrefill || !consultationContext) return;
  const messageField = contactForm.querySelector("textarea[name='message']");
  if (!messageField || messageField.value.trim()) return;
  const inquiryByIntent = {
    survey: "この建物に必要な調査範囲と分析方法について相談したいです。",
    cost: "この建物のアスベスト調査費用と見積りについて相談したいです。",
    procedure: "アスベスト調査と届出の進め方について相談したいです。",
    construction: "アスベスト調査から工事までの進め方について相談したいです。",
    contractor: "アスベスト調査の依頼先と対応範囲について相談したいです。",
    local: "建物所在地に応じたアスベスト調査と届出について相談したいです。",
    check: "簡易チェック結果をもとに、正式なアスベスト調査について相談したいです。",
    default: "この建物に必要なアスベスト調査について相談したいです。",
    general: "この建物に必要なアスベスト調査について相談したいです。"
  };
  messageField.value = inquiryByIntent[consultationContext.intent] || inquiryByIntent.general;
  messageField.dispatchEvent(new Event("input", { bubbles:true }));
})();
