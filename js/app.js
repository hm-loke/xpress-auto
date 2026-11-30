// =======================================================
// XPRESS AUTO SDN BHD - MAIN CONTROLLER ENGINE
// =======================================================

const CONFIG = {
  salesPhone1: "60163360198",
  salesPhone2: "60162300198",
  salesEmail: "xpressusedcar600198@gmail.com",
  featuredYouTubeId: "oX7XJX15wOc",
  businessName: "Xpress Auto Sdn Bhd",
  incorporationDate: "2022-04-15",
  itemsPerPage: 6
};

const defaultDocumentTitle = document.title;

function updateThemeToggleButton() {
  const button = document.getElementById("themeToggleBtn");
  if (!button) return;

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  button.textContent = isDark ? "☀️ Light" : "🌙 Dark";
  button.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} theme`);
  button.setAttribute("aria-pressed", String(isDark));
}

function toggleTheme() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const theme = isDark ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", theme);

  try {
    localStorage.setItem("xpressTheme", theme);
  } catch (error) {
    console.warn("Unable to save theme preference.", error);
  }

  updateThemeToggleButton();
}

// Firebase Web Keys
const firebaseConfig = {
  apiKey: "AIzaSyBm8-nZfajStErxzDQpbABdrY4ivBLEETg",
  authDomain: "xpress-auto.firebaseapp.com",
  projectId: "xpress-auto",
  storageBucket: "xpress-auto.firebasestorage.app",
  messagingSenderId: "946329347755",
  appId: "1:946329347755:web:ba70ca8185b8e240ee39ee"
};

let allCars = [];
let allPlates = [];
let currentView = "cars";
let currentPage = 1;
let currentFilteredCars = [];
let db = null;
let deepLinkHandled = false;

// Lightbox state
let activeModalCar = null;
let activeGalleryIndex = 0;

function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function extractYouTubeVideoId(value) {
  const input = String(value || "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;

  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(input) ? input : `https://${input}`);
  } catch (error) {
    return "";
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  let videoId = "";
  if (hostname === "youtu.be") {
    videoId = url.pathname.split("/").filter(Boolean)[0] || "";
  } else if (hostname === "youtube.com" || hostname === "m.youtube.com") {
    if (url.pathname === "/watch") {
      videoId = url.searchParams.get("v") || "";
    } else {
      const pathMatch = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/);
      videoId = pathMatch ? pathMatch[1] : "";
    }
  }

  return /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : "";
}

function setFeaturedYouTubeId(value) {
  const videoId = extractYouTubeVideoId(value);
  if (!videoId) {
    console.warn("Ignoring invalid featuredYouTubeId setting.");
    return;
  }

  CONFIG.featuredYouTubeId = videoId;
  const iframe = document.getElementById("featuredWalkaroundFrame");
  if (iframe && iframe.dataset.videoId !== videoId) {
    iframe.src = "https://www.youtube.com/embed/" + videoId;
    iframe.dataset.videoId = videoId;
  }
}

function getSafeMediaURL(value, fallback = "assets/brand/logo.png") {
  const url = String(value || "").trim();
  if (!url) return fallback;
  try {
    const parsed = new URL(url, window.location.href);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return url;
  } catch (error) {
    return fallback;
  }
  return fallback;
}
// ==========================================
// 1. DATA INITIALIZATION & REAL-TIME LISTENER
// ==========================================
function updateDynamicYearsInBusiness() {
  const start = new Date(CONFIG.incorporationDate);
  const now = new Date();
  const diffYears = Math.max(1, Math.floor((now - start) / (365.25 * 24 * 60 * 60 * 1000)));
  const yearsEl = document.getElementById("heroYearsCount");
  if (yearsEl) {
    yearsEl.innerText = `${diffYears}+`;
  }
}

function getAvailableCarsOnly() {
  return allCars.filter((car) => String(car.status || "").trim().toLowerCase() !== "sold");
}

function getAvailablePlatesOnly() {
  return allPlates.filter((plate) => String(plate.status || "").trim().toLowerCase() !== "sold");
}

function createSlugFromTitle(title) {
  return (title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function getSafeExternalListingURL(value) {
  const url = String(value || "").trim();
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if ((parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname) return url;
  } catch (error) {
    return "";
  }
  return "";
}
function renderPublicFaqs(faqs) {
  const faqList = document.getElementById("faqList");
  if (!faqList) return;

  const items = Array.isArray(faqs) ? faqs : [];
  const fragment = document.createDocumentFragment();
  items.forEach((faq) => {
    if (!faq || typeof faq.question !== "string" || typeof faq.answer !== "string") return;
    const questionText = faq.question.trim();
    const answerText = faq.answer.trim();
    if (!questionText || !answerText) return;

    const item = document.createElement("details");
    item.className = "faq-item";
    const question = document.createElement("summary");
    question.textContent = questionText;
    const answer = document.createElement("div");
    answer.className = "faq-answer";
    const paragraph = document.createElement("p");
    paragraph.textContent = answerText;
    answer.appendChild(paragraph);
    item.appendChild(question);
    item.appendChild(answer);
    fragment.appendChild(item);
  });

  while (faqList.firstChild) faqList.removeChild(faqList.firstChild);
  faqList.appendChild(fragment);
}
function initializeData() {
  updateDynamicYearsInBusiness();
  setFeaturedYouTubeId(CONFIG.featuredYouTubeId);
  const fallbackFaqs = Array.isArray(window.DEFAULT_FAQS) ? window.DEFAULT_FAQS : [];
  renderPublicFaqs(fallbackFaqs);
  restoreFiltersFromURL();

  if (typeof numberPlatesData !== "undefined" && Array.isArray(numberPlatesData)) {
    allPlates = [...numberPlatesData];
    updatePlateCounters();
  }

  if (typeof firebase !== "undefined" && firebaseConfig.apiKey !== "YOUR_API_KEY") {
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      db = firebase.firestore();

      // 1. Live Showroom Phone & Email Settings
      db.collection("settings").doc("general").onSnapshot((doc) => {
        if (doc.exists) {
          const data = doc.data();
          if (data.salesPhone1) CONFIG.salesPhone1 = data.salesPhone1;
          if (data.salesPhone2) CONFIG.salesPhone2 = data.salesPhone2;
          if (data.salesEmail) CONFIG.salesEmail = data.salesEmail;
          if (data.featuredYouTubeId) setFeaturedYouTubeId(data.featuredYouTubeId);
          applyDynamicContacts();
        }
      });

      // 2. Live Public FAQs
      db.collection("faqs").orderBy("orderIndex", "asc").onSnapshot((snapshot) => {
        const faqs = [];
        snapshot.forEach((doc) => faqs.push(doc.data()));
        renderPublicFaqs(snapshot.empty ? fallbackFaqs : faqs);
      }, (err) => {
        console.warn("Firestore FAQs listener failed, using faqs.js fallback:", err);
        renderPublicFaqs(fallbackFaqs);
      });

      // 3. Live Cars Inventory
      db.collection("cars").onSnapshot((snapshot) => {
        if (!snapshot.empty) {
          allCars = [];
          snapshot.forEach((doc) => {
            allCars.push({ docId: doc.id, ...doc.data() });
          });

          allCars.sort((a, b) => {
            const orderA = a.orderIndex !== undefined ? a.orderIndex : 9999;
            const orderB = b.orderIndex !== undefined ? b.orderIndex : 9999;
            if (orderA !== orderB) return orderA - orderB;
            if (a.createdAt && b.createdAt) return b.createdAt.toMillis() - a.createdAt.toMillis();
            return 0;
          });

          allCars.forEach((car, i) => { car.id = i + 1; });

          populateBrandDropdown();
          restoreFiltersFromURL();
          updateCarCounters();
          handleFilterChange();
          checkDeepLinkCar();
        } else {
          loadFallbackCars();
        }
      }, (err) => {
        console.warn("Firestore cars listener failed, using cars.js fallback:", err);
        loadFallbackCars();
      });

      // 4. Live VIP Number Plates
      db.collection("plates").onSnapshot((snapshot) => {
        if (!snapshot.empty) {
          allPlates = [];
          snapshot.forEach((doc) => {
            allPlates.push({ docId: doc.id, ...doc.data() });
          });

          allPlates.sort((a, b) => {
            const orderA = a.orderIndex !== undefined ? a.orderIndex : 9999;
            const orderB = b.orderIndex !== undefined ? b.orderIndex : 9999;
            if (orderA !== orderB) return orderA - orderB;
            return 0;
          });

          updatePlateCounters();
          if (currentView === "plates") renderPlatesGrid();
        }
      });

      return;
    } catch (e) {
      console.warn("Firebase init error, using local fallback:", e);
    }
  }

  loadFallbackCars();
}

function formatMalaysiaPhoneDisplay(raw) {
  if (!raw) return "";
  const local = raw.startsWith("60") ? "0" + raw.slice(2) : raw;
  return local.length >= 10 ? `${local.slice(0, 3)}-${local.slice(3, 6)} ${local.slice(6)}` : local;
}

function applyDynamicContacts() {
  document.querySelectorAll("[data-sales-wa]").forEach(el => {
    el.href = `https://wa.me/${CONFIG.salesPhone1}`;
  });
  document.querySelectorAll("[data-sales-tel]").forEach(el => {
    el.href = `tel:+${CONFIG.salesPhone1}`;
    if (el.innerText.includes("(Sales)")) {
      el.innerText = `📞 ${formatMalaysiaPhoneDisplay(CONFIG.salesPhone1)} (Sales)`;
    }
  });
  document.querySelectorAll("[data-office-tel]").forEach(el => {
    el.href = `tel:+${CONFIG.salesPhone2}`;
    if (el.innerText.includes("(Office)")) {
      el.innerText = `📞 ${formatMalaysiaPhoneDisplay(CONFIG.salesPhone2)} (Office)`;
    }
  });
  document.querySelectorAll("[data-sales-email]").forEach(el => {
    if (el.href && el.href.includes("?")) {
      const queryPart = el.href.split("?")[1];
      el.href = `mailto:${CONFIG.salesEmail}?${queryPart}`;
    } else {
      el.href = `mailto:${CONFIG.salesEmail}`;
    }
  });
}

function loadFallbackCars() {
  if (typeof carsData !== "undefined" && Array.isArray(carsData)) {
    allCars = carsData.map((car, index) => ({
      id: index + 1,
      ...car
    }));
  }
  populateBrandDropdown();
  restoreFiltersFromURL();
  updateCarCounters();
  handleFilterChange();
  checkDeepLinkCar();
}

function checkDeepLinkCar() {
  if (deepLinkHandled) return;
  const params = new URLSearchParams(window.location.search);
  const carSlug = params.get("car");
  if (!carSlug) return;

  const available = getAvailableCarsOnly();
  const matched = available.find(c => createSlugFromTitle(c.title) === carSlug);
  if (matched) {
    deepLinkHandled = true;
    openCarModal(matched.id);
  }
}

function populateBrandDropdown() {
  const brandSelect = document.getElementById("brandFilter");
  if (!brandSelect) return;
  const previousVal = brandSelect.value || "All";

  const available = getAvailableCarsOnly();
  const brands = [...new Set(available.map(c => c.brand).filter(Boolean))].sort();
  brandSelect.innerHTML = `<option value="All">All Brands</option>` +
    brands.map(b => `<option value="${escapeHTML(b)}">${escapeHTML(b)}</option>`).join("");

  if (brands.includes(previousVal)) {
    brandSelect.value = previousVal;
  }
}

function restoreFiltersFromURL() {
  const params = new URLSearchParams(window.location.search);
  const searchInput = document.getElementById("searchInput");
  const brandInput = document.getElementById("brandFilter");
  const bodyInput = document.getElementById("bodyFilter");
  const sortInput = document.getElementById("sortByFilter");
  const budgetInput = document.getElementById("budgetFilter");

  if (searchInput) searchInput.value = params.get("search") || "";

  const setSelectValue = (select, value, fallback) => {
    if (!select) return;
    select.value = Array.from(select.options).some((option) => option.value === value) ? value : fallback;
  };
  setSelectValue(brandInput, params.get("brand") || "All", "All");
  setSelectValue(bodyInput, params.get("bodyType") || "All", "All");
  setSelectValue(sortInput, params.get("sort") || "featured", "featured");

  if (budgetInput) {
    budgetInput.value = budgetInput.max || "180000";
    if (params.has("budget")) {
      const budget = Number(params.get("budget"));
      const min = Number(budgetInput.min);
      const max = Number(budgetInput.max);
      const step = Number(budgetInput.step) || 1;
      if (Number.isFinite(budget) && budget >= min && budget <= max && (budget - min) % step === 0) {
        budgetInput.value = String(budget);
      }
    }
  }
}

function syncFiltersToURL(search, brand, bodyType, sort, budget) {
  const url = new URL(window.location.href);
  const filters = [
    ["search", search, ""],
    ["brand", brand, "All"],
    ["bodyType", bodyType, "All"],
    ["sort", sort, "featured"],
    ["budget", String(budget), "180000"]
  ];

  filters.forEach(([key, value, defaultValue]) => {
    if (value === defaultValue) {
      url.searchParams.delete(key);
    } else {
      url.searchParams.set(key, value);
    }
  });

  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function updateCarCounters() {
  const availableCars = getAvailableCarsOnly();

  const carCountEl = document.getElementById("countCarsBadge");
  const heroCountEl = document.getElementById("heroCarCount");

  if (carCountEl) carCountEl.innerText = availableCars.length;
  if (heroCountEl) heroCountEl.innerText = `${availableCars.length}+`;
}

function updatePlateCounters() {
  const availablePlates = getAvailablePlatesOnly();
  const plateCountEl = document.getElementById("countPlatesBadge");
  if (plateCountEl) plateCountEl.innerText = availablePlates.length;
}

// ==========================================
// 2. SOCIAL SHARING HANDLER
// ==========================================
function shareShowroom(platform) {
  const shareURL = window.location.origin + window.location.pathname;
  const shareText = "Check out quality 100% flood-free used cars & VIP number plates at Xpress Auto Sdn Bhd (Auto City Seksyen 15, Shah Alam):";

  switch (platform) {
    case "whatsapp":
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText + " " + shareURL)}`, "_blank");
      break;
    case "facebook":
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareURL)}`, "_blank");
      break;
  }
}

function showToastMessage(msg) {
  const toast = document.getElementById("copyToast");
  if (toast) {
    toast.innerText = msg;
    toast.classList.remove("hidden");
    setTimeout(() => toast.classList.add("hidden"), 2200);
  }
}

function copyShowroomLink() {
  const shareURL = window.location.origin + window.location.pathname;
  navigator.clipboard.writeText(shareURL).then(() => {
    showToastMessage("Showroom link copied to clipboard!");
  });
}

function getSpecificCarLink(carTitle) {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("car", createSlugFromTitle(carTitle));
  return url.href;
}

function copySpecificCarLink(carTitle) {
  const deepUrl = getSpecificCarLink(carTitle);
  navigator.clipboard.writeText(deepUrl).then(() => {
    showToastMessage(`Direct link copied for ${carTitle}!`);
  });
}

function copyCarPitch(car) {
  const carTitle = String(car.title || "Vehicle");
  const price = (Number(car.price) || 0).toLocaleString();
  const pitch = [
    carTitle,
    `Price: RM ${price}`,
    `Year: ${car.year || "N/A"}`,
    `Mileage: ${car.mileage || "N/A"}`,
    getSpecificCarLink(carTitle)
  ].join(String.fromCharCode(10));

  if (!navigator.clipboard || !navigator.clipboard.writeText) {
    showToastMessage("Clipboard access is unavailable in this browser.");
    return;
  }
  navigator.clipboard.writeText(pitch).then(() => {
    showToastMessage("Car pitch copied to clipboard!");
  }).catch((error) => {
    console.error("Could not copy the car pitch to the clipboard:", error);
    showToastMessage("Could not copy the car pitch. Please try again.");
  });
}

// ==========================================
// 3. CATEGORY SWITCHER (CARS vs PLATES)
// ==========================================
function switchViewCategory(category, scrollToInventory = false) {
  currentView = category;

  const tabCars = document.getElementById("tabCars");
  const tabPlates = document.getElementById("tabPlates");
  const filterWrapper = document.getElementById("carFilterWrapper");
  const carsView = document.getElementById("carsViewContainer");
  const platesView = document.getElementById("platesViewContainer");

  if (category === "cars") {
    if (tabCars) tabCars.classList.add("active");
    if (tabPlates) tabPlates.classList.remove("active");
    if (filterWrapper) filterWrapper.classList.remove("hidden");
    if (carsView) carsView.classList.remove("hidden");
    if (platesView) platesView.classList.add("hidden");
    renderInventoryPage(1);
  } else {
    if (tabPlates) tabPlates.classList.add("active");
    if (tabCars) tabCars.classList.remove("active");
    if (filterWrapper) filterWrapper.classList.add("hidden");
    if (carsView) carsView.classList.add("hidden");
    if (platesView) platesView.classList.remove("hidden");
    renderPlatesGrid();
  }

  if (scrollToInventory) {
    const inventorySection = document.getElementById("inventory");
    if (inventorySection) {
      requestAnimationFrame(() => {
        inventorySection.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }
}

// ==========================================
// 4. CAR INVENTORY RENDERING (AVAILABLE ONLY)
// ==========================================
function getDynamicBadgeClass(badge) {
  if (!badge) return "badge-blue";
  const b = badge.toLowerCase();
  if (b.includes("mileage") || b.includes("warranty") || b.includes("saver") || b.includes("promo")) return "badge-green";
  if (b.includes("vip") || b.includes("sc") || b.includes("luxury") || b.includes("special") || b.includes("executive")) return "badge-gold";
  if (b.includes("amg") || b.includes("jdm") || b.includes("turbo") || b.includes("rs") || b.includes("performance") || b.includes("kit")) return "badge-red";
  return "badge-blue";
}

function isWithinNewArrivalWindow(createdAt) {
  if (!createdAt) return false;

  const createdDate = typeof createdAt.toDate === "function" ? createdAt.toDate() : new Date(createdAt);
  const ageInMilliseconds = Date.now() - createdDate.getTime();
  const fourteenDaysInMilliseconds = 14 * 24 * 60 * 60 * 1000;
  return Number.isFinite(ageInMilliseconds) && ageInMilliseconds >= 0 && ageInMilliseconds <= fourteenDaysInMilliseconds;
}

function renderInventoryPage(page = 1) {
  currentPage = page;
  const grid = document.getElementById("carGrid");
  if (!grid) return;

  grid.innerHTML = "";
  const totalResults = currentFilteredCars.length;
  const totalPages = Math.ceil(totalResults / CONFIG.itemsPerPage) || 1;

  const countDisplay = document.getElementById("resultsCount");
  if (countDisplay) {
    countDisplay.innerText = `Showing ${totalResults} available vehicles in stock (Page ${currentPage} of ${totalPages})`;
  }

  if (totalResults === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; color: #64748b; padding: 3rem 1rem;">
        <p style="font-size: 1.1rem; margin-bottom: 0.5rem;">No available vehicles found matching your selected criteria.</p>
        <button class="btn-reset-filters" onclick="resetAllFilters()">Reset All Filters</button>
      </div>
    `;
    renderPaginationControls(0);
    return;
  }

  const startIndex = (currentPage - 1) * CONFIG.itemsPerPage;
  const pageItems = currentFilteredCars.slice(startIndex, startIndex + CONFIG.itemsPerPage);

  pageItems.forEach((car) => {
    const safeVideoURL = getSafeMediaURL(car.videoPreview, "");
    const hasVideo = Boolean(safeVideoURL);
    const customBadge = String(car.badge || "").trim();
    const badgeClass = getDynamicBadgeClass(customBadge);
    const showNewArrivalBadge = !customBadge && isWithinNewArrivalWindow(car.createdAt);
    const carPhone = String(car.salesPhone || CONFIG.salesPhone1).replace(/\D/g, "");
    const carTitle = String(car.title || "Vehicle");
    const carId = Number(car.id);
    const carPrice = Number(car.price) || 0;
    const priceFormatted = carPrice.toLocaleString();
    const monthlyInstallment = calculateMonthlyInstallment(
      carPrice,
      carPrice * DEFAULT_DOWN_PAYMENT_RATE,
      DEFAULT_INTEREST_RATE,
      DEFAULT_LOAN_TERM_YEARS
    );
    const imageURL = escapeHTML(getSafeMediaURL(car.mainImage));
    const videoURL = escapeHTML(safeVideoURL);
    const waText = encodeURIComponent(`Hi Xpress Auto Sdn Bhd Sales Team, I saw the ${carTitle} (RM ${priceFormatted}) on your website. Is it available for a viewing/test drive?`);
    const emailSubject = encodeURIComponent(`Vehicle Inquiry: ${carTitle}`);
    const emailBody = encodeURIComponent(`Hi Xpress Auto Sdn Bhd Sales Admin,\n\nI saw the ${carTitle} (RM ${priceFormatted}) on your website and would like to inquire about availability, loan options, and viewing.\n\nThank you.`);

    const card = document.createElement("div");
    card.className = "car-card";
    card.innerHTML = `
      <div class="card-img-wrapper is-loading">
        <span class="badge-tag">${escapeHTML(car.bodyType || "Sedan")}</span>
        ${customBadge ? `<span class="badge-promo ${badgeClass}">${escapeHTML(customBadge)}</span>` : showNewArrivalBadge ? `<span class="badge-new-arrival">New Arrival</span>` : ""}
        <img src="${imageURL}" alt="${escapeHTML(carTitle)}" class="car-card-img" onclick="openCarModal(${carId})" loading="lazy" onload="this.parentElement.classList.remove('is-loading')" onerror="if (this.src.endsWith('/assets/brand/logo.png')) { this.parentElement.classList.remove('is-loading'); return; } this.src='assets/brand/logo.png'">
        ${hasVideo ? `<video class="car-card-video" src="${videoURL}" muted loop playsinline preload="none"></video><span class="video-badge-indicator">▶ Video</span>` : ""}
      </div>
      <div class="car-card-body">
        <div class="car-card-title">${escapeHTML(carTitle)}</div>
        <div class="car-card-price">RM ${priceFormatted}</div>
        ${monthlyInstallment === null ? "" : `<div class="car-card-installment">Est. RM ${monthlyInstallment.toLocaleString()}/mo (${DEFAULT_LOAN_TERM_YEARS} yrs, ${DEFAULT_DOWN_PAYMENT_RATE * 100}% down)</div>`}
        <div class="car-card-meta"><span>📅 ${escapeHTML(car.year || "N/A")}</span><span>🛣️ ${escapeHTML(car.mileage || "N/A")}</span><span>⚙️ ${escapeHTML(car.engine || "Standard")}</span></div>
        <div class="card-btns">
          <button class="btn-card-details" onclick="openCarModal(${carId})">Full Specs</button>
          <a href="${escapeHTML(`mailto:${CONFIG.salesEmail}?subject=${emailSubject}&body=${emailBody}`)}" class="btn-card-email" title="Inquire via Email">✉️</a>
          <a href="https://wa.me/${escapeHTML(carPhone)}?text=${waText}" target="_blank" rel="noopener" class="btn-card-wa">💬 WhatsApp</a>
        </div>
      </div>
    `;
    if (hasVideo) {
      const vid = card.querySelector(".car-card-video");
      card.addEventListener("mouseenter", () => { if (vid) vid.play().catch(() => {}); });
      card.addEventListener("mouseleave", () => { if (vid) { vid.pause(); vid.currentTime = 0; } });
    }
    grid.appendChild(card);
  });

  renderPaginationControls(totalResults);
}

// ==========================================
// 5. VIP NUMBER PLATES RENDERING (AVAILABLE ONLY)
// ==========================================
function renderPlatesGrid() {
  const grid = document.getElementById("platesGrid");
  if (!grid) return;

  grid.innerHTML = "";
  const availablePlates = getAvailablePlatesOnly();

  availablePlates.forEach((p) => {
    const plate = String(p.plate || "");
    const priceFormatted = Number(p.price || 0).toLocaleString();
    const waText = encodeURIComponent(`Hi Xpress Auto Sdn Bhd Sales Team, I am interested in purchasing the VIP Number Plate ${plate} (RM ${priceFormatted}). Please advise on JPJ interchange transfer.`);
    const emailSubject = encodeURIComponent(`VIP Plate Inquiry: ${plate}`);
    const emailBody = encodeURIComponent(`Hi Xpress Auto Sdn Bhd Sales Admin,\n\nI am interested in the VIP Number Plate ${plate} (RM ${priceFormatted}). Please advise on availability and JPJ interchange transfer procedure.\n\nThank you.`);
    const card = document.createElement("div");
    card.className = "plate-card";
    card.innerHTML = `
      <div>
        <div class="plate-type">${escapeHTML(p.type || "VIP Number Plate")}</div>
        <div class="plate-badge-box"><div class="plate-text">${escapeHTML(plate)}</div></div>
        <div class="plate-package">${escapeHTML(p.package || "Plate Number Only")}</div>
        <div class="plate-price">RM ${priceFormatted}</div>
        <div class="plate-desc">${escapeHTML(p.description || "")}</div>
      </div>
      <div style="display: flex; gap: 0.5rem;">
        <a href="https://wa.me/${escapeHTML(String(CONFIG.salesPhone1).replace(/\D/g, ""))}?text=${waText}" target="_blank" rel="noopener" class="btn-plate-wa" style="flex: 2;">💬 WhatsApp</a>
        <a href="${escapeHTML(`mailto:${CONFIG.salesEmail}?subject=${emailSubject}&body=${emailBody}`)}" class="btn-plate-email" style="flex: 1;">✉️ Email</a>
      </div>
    `;
    grid.appendChild(card);
  });
}

// ==========================================
// 6. PAGINATION CONTROLS
// ==========================================
function renderPaginationControls(totalItems) {
  const container = document.getElementById("paginationControls");
  if (!container) return;

  container.innerHTML = "";
  const totalPages = Math.ceil(totalItems / CONFIG.itemsPerPage);
  if (totalPages <= 1) return;

  const prevBtn = document.createElement("button");
  prevBtn.className = "page-btn";
  prevBtn.innerText = "← Previous";
  prevBtn.disabled = currentPage === 1;
  prevBtn.onclick = () => {
    if (currentPage > 1) {
      renderInventoryPage(currentPage - 1);
      document.getElementById("inventory").scrollIntoView({ behavior: "smooth" });
    }
  };
  container.appendChild(prevBtn);

  for (let i = 1; i <= totalPages; i++) {
    const numBtn = document.createElement("button");
    numBtn.className = `page-btn ${i === currentPage ? "active" : ""}`;
    numBtn.innerText = i;
    numBtn.onclick = () => {
      renderInventoryPage(i);
      document.getElementById("inventory").scrollIntoView({ behavior: "smooth" });
    };
    container.appendChild(numBtn);
  }

  const nextBtn = document.createElement("button");
  nextBtn.className = "page-btn";
  nextBtn.innerText = "Next →";
  nextBtn.disabled = currentPage === totalPages;
  nextBtn.onclick = () => {
    if (currentPage < totalPages) {
      renderInventoryPage(currentPage + 1);
      document.getElementById("inventory").scrollIntoView({ behavior: "smooth" });
    }
  };
  container.appendChild(nextBtn);
}

// ==========================================
// 7. MULTI-VARIABLE SEARCH & FILTER ENGINE
// ==========================================
function setBudgetPreset(maxBudget) {
  const budgetInput = document.getElementById("budgetFilter");
  if (!budgetInput) return;
  budgetInput.value = String(maxBudget);
  handleFilterChange();
}

function handleFilterChange() {
  const searchInput = document.getElementById("searchInput");
  const brandInput = document.getElementById("brandFilter");
  const bodyInput = document.getElementById("bodyFilter");
  const sortInput = document.getElementById("sortByFilter");
  const budgetInput = document.getElementById("budgetFilter");

  const searchVal = searchInput ? searchInput.value.toLowerCase().trim() : "";
  const brandVal = brandInput ? brandInput.value : "All";
  const bodyVal = bodyInput ? bodyInput.value : "All";
  const sortVal = sortInput ? sortInput.value : "featured";
  const maxPrice = budgetInput ? parseInt(budgetInput.value) : 180000;

  const budgetDisplay = document.getElementById("budgetValue");
  if (budgetDisplay) budgetDisplay.innerText = maxPrice.toLocaleString();
  document.querySelectorAll(".budget-preset").forEach((button) => {
    const isAllBudgets = button.dataset.budgetPreset === "all";
    const isActive = Number(button.dataset.budget) === maxPrice && (maxPrice !== 180000 || isAllBudgets);
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  syncFiltersToURL(searchInput ? searchInput.value.trim() : "", brandVal, bodyVal, sortVal, maxPrice);

  const activeFilterCount = [
    searchVal !== "",
    brandVal !== "All",
    bodyVal !== "All",
    sortVal !== "featured",
    maxPrice !== 180000
  ].filter(Boolean).length;
  const activeFilterStatus = document.getElementById("activeFilterStatus");
  if (activeFilterStatus) {
    activeFilterStatus.innerText = activeFilterCount === 0
      ? "No active filters"
      : `${activeFilterCount} active ${activeFilterCount === 1 ? "filter" : "filters"}`;
    activeFilterStatus.classList.toggle("has-active-filters", activeFilterCount > 0);
  }
  const resetFiltersButton = document.getElementById("resetCarFiltersButton");
  if (resetFiltersButton) resetFiltersButton.disabled = activeFilterCount === 0;

  // Always exclude sold vehicles from customer-facing results
  currentFilteredCars = getAvailableCarsOnly().filter((car) => {
    const matchesSearch =
      (car.title && car.title.toLowerCase().includes(searchVal)) ||
      (car.description && car.description.toLowerCase().includes(searchVal)) ||
      (car.highlights && car.highlights.some((h) => h.toLowerCase().includes(searchVal)));

    const matchesBrand = brandVal === "All" || car.brand === brandVal;
    const matchesBody = bodyVal === "All" || car.bodyType === bodyVal;
    const matchesPrice = Number(car.price || 0) <= maxPrice;

    return matchesSearch && matchesBrand && matchesBody && matchesPrice;
  });

  if (sortVal === "price-asc") {
    currentFilteredCars.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
  } else if (sortVal === "price-desc") {
    currentFilteredCars.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
  } else if (sortVal === "year-desc") {
    currentFilteredCars.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
  }

  renderInventoryPage(1);
}

function resetAllFilters() {
  if (document.getElementById("searchInput")) document.getElementById("searchInput").value = "";
  if (document.getElementById("brandFilter")) document.getElementById("brandFilter").value = "All";
  if (document.getElementById("bodyFilter")) document.getElementById("bodyFilter").value = "All";
  if (document.getElementById("sortByFilter")) document.getElementById("sortByFilter").value = "featured";
  if (document.getElementById("budgetFilter")) document.getElementById("budgetFilter").value = 180000;
  handleFilterChange();
}

// ==========================================
// 8. LIGHTBOX DETAIL MODAL (WITH EMAIL & SHARE)
// ==========================================
function getSimilarAvailableCars(car) {
  const currentPrice = Number(car.price) || 0;
  const currentBodyType = String(car.bodyType || "").trim().toLowerCase();
  const currentBrand = String(car.brand || "").trim().toLowerCase();

  return getAvailableCarsOnly()
    .filter((candidate) => candidate.id !== car.id)
    .map((candidate) => {
      const sameBodyType = currentBodyType && String(candidate.bodyType || "").trim().toLowerCase() === currentBodyType;
      const sameBrand = currentBrand && String(candidate.brand || "").trim().toLowerCase() === currentBrand;
      return {
        car: candidate,
        matchCount: Number(Boolean(sameBodyType)) + Number(Boolean(sameBrand)),
        priceDifference: Math.abs((Number(candidate.price) || 0) - currentPrice)
      };
    })
    .sort((a, b) => b.matchCount - a.matchCount || a.priceDifference - b.priceDifference)
    .slice(0, 3)
    .map((item) => item.car);
}

function renderSimilarCars(car) {
  const similarCars = getSimilarAvailableCars(car);
  if (similarCars.length === 0) return "";

  return `
    <section class="similar-cars-section" aria-label="Similar available cars">
      <h3>Similar Available Cars</h3>
      <div class="similar-cars-grid">
        ${similarCars.map((similarCar) => {
          const similarCarId = Number(similarCar.id);
          const similarCarTitle = String(similarCar.title || "Vehicle");
          const similarCarPrice = (Number(similarCar.price) || 0).toLocaleString();
          const similarCarImage = escapeHTML(getSafeMediaURL(similarCar.mainImage));
          return `<button type="button" class="similar-car-card" onclick="openCarModal(${similarCarId})" aria-label="${escapeHTML(`View ${similarCarTitle}`)}">
            <img src="${similarCarImage}" alt="" class="similar-car-card-image" loading="lazy" onerror="if (this.src.endsWith('/assets/brand/logo.png')) { this.onerror=null; return; } this.src='assets/brand/logo.png'">
            <span class="similar-car-card-details">
              <span class="similar-car-card-title">${escapeHTML(similarCarTitle)}</span>
              <span class="similar-car-card-meta">${escapeHTML(similarCar.year || "N/A")} · ${escapeHTML(similarCar.bodyType || "Vehicle")}</span>
              <span class="similar-car-card-price">RM ${similarCarPrice}</span>
            </span>
          </button>`;
        }).join("")}
      </div>
    </section>
  `;
}

function openCarModal(id) {
  const car = getAvailableCarsOnly().find((c) => c.id === id);
  if (!car) return;

  activeModalCar = car;
  activeGalleryIndex = 0;
  const carPhone = String(car.salesPhone || CONFIG.salesPhone1).replace(/\D/g, "");
  const carTitle = String(car.title || "Vehicle");
  document.title = `${carTitle} | ${CONFIG.businessName}`;
  const externalListingURL = getSafeExternalListingURL(car.mudahUrl || car.externalListingUrl || car.externalUrl);
  const priceValue = Number(car.price) || 0;
  const priceFormatted = priceValue.toLocaleString();
  const galleryList = (Array.isArray(car.gallery) && car.gallery.length > 0 ? car.gallery : [car.mainImage])
    .map(getSafeMediaURL);
  const waText = encodeURIComponent(`Hi Xpress Auto Sdn Bhd Sales Team, I would like to inquire about the ${carTitle} (RM ${priceFormatted}).`);
  const emailSubject = encodeURIComponent(`Vehicle Inquiry: ${carTitle}`);
  const emailBody = encodeURIComponent(`Hi Xpress Auto Sdn Bhd Sales Admin,\n\nI would like to inquire about the following vehicle:\n• Model: ${carTitle}\n• Price: RM ${priceFormatted}\n• Year: ${car.year || "N/A"}\n• Mileage: ${car.mileage || "N/A"}\n\nPlease advise on availability and loan options.\n\nThank you.`);
  const content = document.getElementById("modalContent");
  const thumbsHTML = galleryList.map((img, index) =>
    `<img src="${escapeHTML(img)}" onclick="jumpModalGallery(${index})" alt="Thumbnail ${index + 1}" class="modal-thumb ${index === 0 ? "active-thumb" : ""}" onerror="if (this.src.endsWith('/assets/brand/logo.png')) { this.parentElement.classList.remove('is-loading'); return; } this.src='assets/brand/logo.png'">`
  ).join("");
  const highlightsHTML = Array.isArray(car.highlights) && car.highlights.length > 0
    ? `<div class="modal-highlights-section"><strong>Key Highlights & Upgrades:</strong><div class="highlights-grid">${car.highlights.map((h) => `<span class="highlight-chip">✓ ${escapeHTML(h)}</span>`).join("")}</div></div>`
    : "";
  const similarCarsHTML = renderSimilarCars(car);

  content.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.8rem; padding-right: 1.8rem;">
      <div>
        <h2 style="color: var(--accent); font-size: 1.35rem; margin-bottom: 0.3rem;">${escapeHTML(carTitle)}</h2>
        <h3 style="color: var(--gold); font-size: 1.5rem; margin-bottom: 0.8rem;">RM ${priceFormatted}</h3>
      </div>
      <div style="display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem;">
        <button type="button" class="btn-share-car-link" title="Copy direct link to this car">🔗 Share Car</button>
        <button type="button" class="btn-share-car-link btn-copy-car-pitch" title="Copy vehicle summary and direct link">📋 Copy Pitch</button>
      </div>
    </div>
    <div class="modal-main-img-wrapper is-loading">
      <img id="mainModalImg" src="${escapeHTML(galleryList[0])}" class="modal-main-img" alt="${escapeHTML(carTitle)}" onload="this.parentElement.classList.remove('is-loading')" onerror="if (this.src.endsWith('/assets/brand/logo.png')) { this.parentElement.classList.remove('is-loading'); return; } this.src='assets/brand/logo.png'">
      ${galleryList.length > 1 ? `<button type="button" class="modal-nav-arrow modal-nav-prev" onclick="shiftModalGallery(-1)" aria-label="Previous image">‹</button><button type="button" class="modal-nav-arrow modal-nav-next" onclick="shiftModalGallery(1)" aria-label="Next image">›</button>` : ""}
    </div>
    <div class="modal-thumbnails-wrapper">${thumbsHTML}</div>
    ${highlightsHTML}
    <div class="modal-desc-box"><strong>Showroom Notes:</strong><br>${escapeHTML(car.description || "Puspakom inspected, 100% flood-free guaranteed, and test-drive ready.")}</div>
    <div class="modal-specs">
      <div><strong>Manufacture Year:</strong> ${escapeHTML(car.year || "N/A")}</div>
      <div><strong>Mileage:</strong> ${escapeHTML(car.mileage || "N/A")}</div>
      <div><strong>Engine Spec:</strong> ${escapeHTML(car.engine || "Standard")}</div>
      <div><strong>Transmission:</strong> ${escapeHTML(car.transmission || "Automatic")}</div>
      <div><strong>Fuel Type:</strong> ${escapeHTML(car.fuel || "Petrol")}</div>
      <div><strong>Status:</strong> <span style="font-weight: 800; color: #16a34a;">AVAILABLE</span></div>
    </div>
    <div class="modal-action-buttons">
      <button type="button" class="btn-modal-book">📅 Book Test Drive</button>
      <a href="https://wa.me/${escapeHTML(carPhone)}?text=${waText}" target="_blank" rel="noopener" class="btn-modal-wa">💬 WhatsApp</a>
      <a href="${escapeHTML(`mailto:${CONFIG.salesEmail}?subject=${emailSubject}&body=${emailBody}`)}" class="btn-modal-email">✉️ Email Admin</a>
      <a href="#calculator" onclick="prefillCalculator(${priceValue})" class="btn-modal-calc">📊 Loan Calc</a>
      ${externalListingURL ? `<a href="${escapeHTML(externalListingURL)}" target="_blank" rel="noopener noreferrer" class="btn-modal-mudah">🔗 View External Listing</a>` : ""}
    </div>
    ${similarCarsHTML}
  `;
  content.querySelector(".btn-share-car-link").addEventListener("click", () => copySpecificCarLink(carTitle));
  content.querySelector(".btn-copy-car-pitch").addEventListener("click", () => copyCarPitch(car));
  content.querySelector(".btn-modal-book").addEventListener("click", () => {
    closeCarModal();
    openBookingModal(`${carTitle} (RM ${priceFormatted})`);
  });
  document.getElementById("detailModal").style.display = "flex";
}
function jumpModalGallery(index) {
  if (!activeModalCar) return;
  const list = (Array.isArray(activeModalCar.gallery) && activeModalCar.gallery.length > 0 ? activeModalCar.gallery : [activeModalCar.mainImage]).map(getSafeMediaURL);
  if (index < 0 || index >= list.length) return;
  activeGalleryIndex = index;

  const mainImage = document.getElementById("mainModalImg");
  if (mainImage.getAttribute("src") !== list[activeGalleryIndex]) {
    mainImage.parentElement.classList.add("is-loading");
    mainImage.src = list[activeGalleryIndex];
  }
  const allThumbs = document.querySelectorAll(".modal-thumb");
  allThumbs.forEach((t, i) => {
    t.classList.toggle("active-thumb", i === activeGalleryIndex);
    if (i === activeGalleryIndex) t.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  });
}

function shiftModalGallery(step) {
  if (!activeModalCar) return;
  const list = (Array.isArray(activeModalCar.gallery) && activeModalCar.gallery.length > 0 ? activeModalCar.gallery : [activeModalCar.mainImage]).map(getSafeMediaURL);
  let nextIndex = activeGalleryIndex + step;
  if (nextIndex < 0) nextIndex = list.length - 1;
  if (nextIndex >= list.length) nextIndex = 0;
  jumpModalGallery(nextIndex);
}

function closeCarModal() {
  document.getElementById("detailModal").style.display = "none";
  document.title = defaultDocumentTitle;
}

// ==========================================
// 8B. TEST DRIVE & APPOINTMENT BOOKING MODAL
// ==========================================
function populateBookingVehicleDropdown(filterQuery = "", preselectValue = "") {
  const selectEl = document.getElementById("bookVehicle");
  if (!selectEl) return;

  const q = filterQuery.toLowerCase().trim();
  const availableCars = getAvailableCarsOnly();
  const availablePlates = getAvailablePlatesOnly();

  const filteredCars = availableCars.filter(c =>
    !q ||
    (c.title && c.title.toLowerCase().includes(q)) ||
    (c.brand && c.brand.toLowerCase().includes(q)) ||
    (c.year && c.year.toString().includes(q))
  );

  const filteredPlates = availablePlates.filter(p =>
    !q ||
    (p.plate && p.plate.toLowerCase().includes(q)) ||
    (p.type && p.type.toLowerCase().includes(q))
  );

  let html = `<option value="General Showroom Visit / Browse All Stock">General Showroom Visit / Browse All Stock</option>`;

  if (filteredCars.length > 0) {
    html += `<optgroup label="🚗 Available Showroom Cars (${filteredCars.length})">`;
    filteredCars.forEach(c => {
      const label = `${c.title || "Vehicle"} (RM ${Number(c.price || 0).toLocaleString()})`;
      html += `<option value="${escapeHTML(label)}">${escapeHTML(label)}</option>`;
    });
    html += `</optgroup>`;
  }

  if (filteredPlates.length > 0) {
    html += `<optgroup label="🔢 Available VIP Number Plates (${filteredPlates.length})">`;
    filteredPlates.forEach(p => {
      const label = `VIP Plate: ${p.plate || ""} (RM ${Number(p.price || 0).toLocaleString()})`;
      html += `<option value="${escapeHTML(label)}">${escapeHTML(label)}</option>`;
    });
    html += `</optgroup>`;
  }

  selectEl.innerHTML = html;

  if (preselectValue) {
    const matchOption = Array.from(selectEl.options).find(opt => opt.value === preselectValue);
    if (matchOption) {
      selectEl.value = preselectValue;
    }
  } else if (q && filteredCars.length > 0) {
    selectEl.selectedIndex = 1;
  }
}

function filterBookingVehicleOptions(query) {
  populateBookingVehicleDropdown(query);
}

function openBookingModal(prefillVehicle = "") {
  const modal = document.getElementById("bookingModal");
  if (!modal) return;

  const dateInput = document.getElementById("bookDate");
  if (dateInput && !dateInput.value) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    dateInput.value = tomorrow.toISOString().split("T")[0];
    dateInput.min = new Date().toISOString().split("T")[0];
  }

  const searchInput = document.getElementById("bookVehicleSearch");
  if (searchInput) searchInput.value = "";

  populateBookingVehicleDropdown("", prefillVehicle);
  modal.style.display = "flex";
}

function closeBookingModal() {
  const modal = document.getElementById("bookingModal");
  if (modal) modal.style.display = "none";
}

function buildBookingDetails() {
  const purpose = document.getElementById("bookPurpose").value;
  const vehicle = document.getElementById("bookVehicle").value || "General Showroom Visit";
  const rawDate = document.getElementById("bookDate").value;
  const time = document.getElementById("bookTime").value;
  const name = document.getElementById("bookName").value.trim();

  const formattedDate = rawDate
    ? new Date(rawDate).toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : rawDate;

  return { purpose, vehicle, formattedDate, time, name };
}

function submitBooking(e) {
  e.preventDefault();
  const { purpose, vehicle, formattedDate, time, name } = buildBookingDetails();

  const message =
    `Hi Xpress Auto Sdn Bhd Sales Team, I would like to book an appointment:\n\n` +
    `• *Name:* ${name}\n` +
    `• *Purpose:* ${purpose}\n` +
    `• *Vehicle / Plate:* ${vehicle}\n` +
    `• *Date:* ${formattedDate}\n` +
    `• *Time:* ${time}\n\n` +
    `Please confirm if this slot is available. Thank you!`;

  closeBookingModal();
  window.open(`https://wa.me/${CONFIG.salesPhone1}?text=${encodeURIComponent(message)}`, "_blank");
}

function submitBookingEmail() {
  const form = document.querySelector("#bookingModal form");
  if (form && !form.reportValidity()) return;

  const { purpose, vehicle, formattedDate, time, name } = buildBookingDetails();
  const subject = `Appointment Booking: ${purpose} (${name})`;
  const body =
    `Hi Xpress Auto Sdn Bhd Sales Admin,\n\n` +
    `I would like to book a showroom appointment:\n\n` +
    `• Name: ${name}\n` +
    `• Purpose: ${purpose}\n` +
    `• Vehicle / Plate: ${vehicle}\n` +
    `• Preferred Date: ${formattedDate}\n` +
    `• Preferred Time: ${time}\n\n` +
    `Please confirm if this slot is available.\n\nThank you!`;

  closeBookingModal();
  window.location.href = `mailto:${CONFIG.salesEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

window.onclick = function (e) {
  const detailModal = document.getElementById("detailModal");
  const careerModal = document.getElementById("careerModal");
  const bookingModal = document.getElementById("bookingModal");
  if (e.target === detailModal) closeCarModal();
  if (e.target === careerModal) closeCareerModal();
  if (e.target === bookingModal) closeBookingModal();
};

window.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    closeCarModal();
    closeCareerModal();
    closeBookingModal();
  }
  const detailModal = document.getElementById("detailModal");
  if (detailModal && detailModal.style.display === "flex") {
    if (e.key === "ArrowLeft") shiftModalGallery(-1);
    if (e.key === "ArrowRight") shiftModalGallery(1);
  }
});

// ==========================================
// 9. LOAN CALCULATOR
// ==========================================
const DEFAULT_DOWN_PAYMENT_RATE = 0.1;
const DEFAULT_INTEREST_RATE = 3.5;
const DEFAULT_LOAN_TERM_YEARS = 9;

function calculateMonthlyInstallment(price, downPayment, annualRate, termYears) {
  const loanAmount = price - downPayment;
  if (loanAmount <= 0) return null;

  const interestTotal = loanAmount * (annualRate / 100) * termYears;
  return Math.round((loanAmount + interestTotal) / (termYears * 12));
}

function runLoanCalculation() {
  const price = parseFloat(document.getElementById("calcPrice").value) || 0;
  const down = parseFloat(document.getElementById("calcDown").value) || 0;
  const rate = parseFloat(document.getElementById("calcRate").value) || DEFAULT_INTEREST_RATE;
  const years = parseInt(document.getElementById("calcYears").value, 10);
  const resultDisplay = document.getElementById("calcResultDisplay");
  const monthly = calculateMonthlyInstallment(price, down, rate, years);

  if (monthly === null) {
    resultDisplay.innerText = "Down payment exceeds selling price.";
    return;
  }

  resultDisplay.innerHTML = `Estimated Monthly Payment: <strong>RM ${monthly.toLocaleString()} / month</strong>`;
}

function prefillCalculator(price) {
  closeCarModal();
  const priceInput = document.getElementById("calcPrice");
  const downInput = document.getElementById("calcDown");
  const rateInput = document.getElementById("calcRate");
  const yearsInput = document.getElementById("calcYears");

  if (priceInput && downInput) {
    priceInput.value = price;
    downInput.value = price * DEFAULT_DOWN_PAYMENT_RATE;
    if (rateInput) rateInput.value = DEFAULT_INTEREST_RATE;
    if (yearsInput) yearsInput.value = DEFAULT_LOAN_TERM_YEARS;
    runLoanCalculation();
  }
}

// ==========================================
// 10. TRADE-IN LEAD FORM (WHATSAPP & EMAIL)
// ==========================================
function submitTradeIn(e) {
  e.preventDefault();
  const name = document.getElementById("custName").value;
  const phone = document.getElementById("custPhone").value;
  const model = document.getElementById("tradeModel").value;
  const income = document.getElementById("monthlyIncome").value;

  const msg = encodeURIComponent(
    `Hi Xpress Auto Sdn Bhd Sales Team, my name is ${name} (${phone}). I would like to get a trade-in quote for my ${model}. My salary bracket is ${income}.`
  );
  window.open(`https://wa.me/${CONFIG.salesPhone1}?text=${msg}`, "_blank");
}

function submitTradeInEmail() {
  const form = document.querySelector("#tradein form");
  if (form && !form.reportValidity()) return;

  const name = document.getElementById("custName").value;
  const phone = document.getElementById("custPhone").value;
  const model = document.getElementById("tradeModel").value;
  const income = document.getElementById("monthlyIncome").value;

  const subject = `Trade-In Valuation Request: ${model} (${name})`;
  const body =
    `Hi Xpress Auto Sdn Bhd Sales Admin,\n\n` +
    `I would like to request a trade-in appraisal & loan pre-check:\n\n` +
    `• Name: ${name}\n` +
    `• Contact Number: ${phone}\n` +
    `• Current Car Model: ${model}\n` +
    `• Monthly Salary Bracket: ${income}\n\n` +
    `Thank you!`;

  window.location.href = `mailto:${CONFIG.salesEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// ==========================================
// 11. BOOTSTRAP
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
  updateThemeToggleButton();
  initializeData();
  runLoanCalculation();
});
