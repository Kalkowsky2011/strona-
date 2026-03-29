const STORAGE_KEYS = {
  users: "streamer-page-users",
  session: "streamer-page-session"
};

const TWITCH = {
  authorizeUrl: "https://id.twitch.tv/oauth2/authorize",
  validateUrl: "https://id.twitch.tv/oauth2/validate"
};

const state = {
  config: null,
  users: loadUsers(),
  sessionUser: loadSessionUser()
};

const elements = {
  brandName: document.getElementById("brandName"),
  heroTitle: document.getElementById("heroTitle"),
  heroTagline: document.getElementById("heroTagline"),
  heroAvatar: document.getElementById("heroAvatar"),
  heroBanner: document.getElementById("heroBanner"),
  socialGrid: document.getElementById("socialGrid"),
  aboutText: document.getElementById("aboutText"),
  scheduleList: document.getElementById("scheduleList"),
  donationText: document.getElementById("donationText"),
  donationLink: document.getElementById("donationLink"),
  gearList: document.getElementById("gearList"),
  contactText: document.getElementById("contactText"),
  contactMail: document.getElementById("contactMail"),
  viewerCountStat: document.getElementById("viewerCountStat"),
  shopItemsStat: document.getElementById("shopItemsStat"),
  dailyRewardStat: document.getElementById("dailyRewardStat"),
  nextStreamLabel: document.getElementById("nextStreamLabel"),
  nextStreamStatus: document.getElementById("nextStreamStatus"),
  countdownDays: document.getElementById("countdownDays"),
  countdownHours: document.getElementById("countdownHours"),
  countdownMinutes: document.getElementById("countdownMinutes"),
  countdownSeconds: document.getElementById("countdownSeconds"),
  shopGrid: document.getElementById("shopGrid"),
  accountName: document.getElementById("accountName"),
  accountPoints: document.getElementById("accountPoints"),
  accountStreak: document.getElementById("accountStreak"),
  claimRewardButton: document.getElementById("claimRewardButton"),
  logoutButton: document.getElementById("logoutButton"),
  rewardMessage: document.getElementById("rewardMessage"),
  authMessage: document.getElementById("authMessage"),
  twitchLoginButton: document.getElementById("twitchLoginButton"),
  twitchLogoutButton: document.getElementById("twitchLogoutButton")
};

init();

async function init() {
  bindEvents();
  handleOAuthRedirect();
  await loadPublicConfig();
  startCountdownTimer();
  await validateExistingSession();
  renderPage();
  renderAccountState();
}

async function loadPublicConfig() {
  const response = await fetch("/api/public-config");
  state.config = await response.json();
}

function loadUsers() {
  const saved = localStorage.getItem(STORAGE_KEYS.users);
  if (!saved) return {};
  try {
    return JSON.parse(saved);
  } catch {
    return {};
  }
}

function loadSessionUser() {
  const saved = localStorage.getItem(STORAGE_KEYS.session);
  if (!saved) return null;
  try {
    return JSON.parse(saved);
  } catch {
    return null;
  }
}

function saveUsers() {
  localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(state.users));
}

function saveSession() {
  if (state.sessionUser) {
    localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(state.sessionUser));
  } else {
    localStorage.removeItem(STORAGE_KEYS.session);
  }
}

function bindEvents() {
  elements.claimRewardButton.addEventListener("click", handleClaimReward);
  elements.logoutButton.addEventListener("click", handleLogout);
  elements.twitchLoginButton.addEventListener("click", startTwitchLogin);
  elements.twitchLogoutButton.addEventListener("click", handleLogout);
}

function startTwitchLogin() {
  if (!state.config?.twitchClientId || !state.config?.twitchRedirectUri) {
    setMessage(elements.authMessage, "Streamer nie skonfigurowal jeszcze logowania Twitch.", true);
    return;
  }

  const params = new URLSearchParams({
    client_id: state.config.twitchClientId,
    redirect_uri: state.config.twitchRedirectUri,
    response_type: "token",
    scope: "",
    force_verify: "false"
  });

  window.location.href = `${TWITCH.authorizeUrl}?${params.toString()}`;
}

function handleOAuthRedirect() {
  const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
  if (!hash) return;

  const params = new URLSearchParams(hash);
  const accessToken = params.get("access_token");
  const error = params.get("error");

  if (error) {
    setMessage(elements.authMessage, "Logowanie przez Twitch zostalo anulowane lub odrzucone.", true);
    clearUrlHash();
    return;
  }

  if (!accessToken) return;

  state.sessionUser = { accessToken };
  saveSession();
  clearUrlHash();
}

async function validateExistingSession() {
  if (!state.sessionUser?.accessToken) return;

  try {
    const profile = await validateTwitchToken(state.sessionUser.accessToken);
    ensureViewerProfile(profile);
    setMessage(elements.authMessage, `Zalogowano przez Twitch jako ${profile.login}.`);
    setAutoValidation();
  } catch {
    state.sessionUser = null;
    saveSession();
    setMessage(elements.authMessage, "Sesja Twitch wygasla. Zaloguj sie ponownie.", true);
  }
}

async function validateTwitchToken(accessToken) {
  const response = await fetch(TWITCH.validateUrl, {
    headers: {
      Authorization: `OAuth ${accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error("Token validation failed");
  }

  const data = await response.json();
  return {
    accessToken,
    userId: data.user_id,
    login: data.login
  };
}

function ensureViewerProfile(profile) {
  const profileKey = getViewerKey(profile.userId, profile.login);
  if (!state.users[profileKey]) {
    state.users[profileKey] = {
      twitchUserId: profile.userId,
      twitchLogin: profile.login,
      points: 0,
      streak: 0,
      lastClaimDate: null,
      purchases: []
    };
  }

  state.sessionUser = {
    accessToken: profile.accessToken,
    userId: profile.userId,
    login: profile.login,
    profileKey
  };

  saveUsers();
  saveSession();
}

function setAutoValidation() {
  window.clearInterval(window.__twitchValidationTimer);
  window.__twitchValidationTimer = window.setInterval(async () => {
    if (!state.sessionUser?.accessToken) return;
    try {
      const profile = await validateTwitchToken(state.sessionUser.accessToken);
      ensureViewerProfile(profile);
      renderAccountState();
    } catch {
      handleLogout(false);
      setMessage(elements.authMessage, "Sesja Twitch wygasla. Zaloguj sie ponownie.", true);
    }
  }, 55 * 60 * 1000);
}

function renderPage() {
  const config = state.config;
  if (!config) return;

  elements.brandName.textContent = config.streamerName;
  elements.heroTitle.textContent = config.streamerName;
  elements.heroTagline.textContent = config.tagline;
  elements.heroAvatar.src = config.avatarUrl;
  elements.heroBanner.style.backgroundImage = `linear-gradient(135deg, rgba(76, 255, 122, 0.12), rgba(76, 255, 122, 0.05)), url("${config.bannerUrl}")`;
  elements.aboutText.textContent = config.about;
  elements.donationText.textContent = config.donationDescription;
  elements.donationLink.href = config.donationUrl || "#";
  elements.contactText.textContent = config.contactDescription;
  elements.contactMail.textContent = config.contactEmail || "Dodaj email";
  elements.contactMail.href = config.contactEmail ? `mailto:${config.contactEmail}` : "#";
  elements.viewerCountStat.textContent = String(Object.keys(state.users).length);
  elements.shopItemsStat.textContent = String(config.shop.length);
  elements.dailyRewardStat.textContent = String(config.dailyReward);
  renderSocials();
  renderSchedule();
  renderGear();
  renderShop();
  renderNextStreamCountdown();
}

function renderSocials() {
  elements.socialGrid.innerHTML = "";
  Object.entries(state.config.socials).forEach(([name, url]) => {
    const card = document.createElement("a");
    card.className = "social-card";
    card.href = url || "#";
    card.target = "_blank";
    card.rel = "noreferrer";
    card.innerHTML = `<span class="social-card__label">${name}</span><span class="social-card__url">${url || "Dodaj link"}</span>`;
    elements.socialGrid.appendChild(card);
  });
}

function renderSchedule() {
  elements.scheduleList.innerHTML = "";
  state.config.schedule.forEach((item) => {
    const isCancelled = isCancelledStream(item);
    const entry = document.createElement("article");
    entry.className = `schedule-item${isCancelled ? " schedule-item--cancelled" : ""}`;
    entry.innerHTML = `
      <span class="schedule-item__day">${item.day || "-"}${isCancelled ? ' <span class="schedule-item__badge">ODWOLANY</span>' : ""}</span>
      <span class="schedule-item__meta">${item.time || "-"} • ${item.description || ""}</span>
    `;
    elements.scheduleList.appendChild(entry);
  });
}

function renderGear() {
  elements.gearList.innerHTML = "";
  state.config.gear.forEach((item) => {
    const entry = document.createElement("article");
    entry.className = "gear-item";
    entry.innerHTML = `<span class="gear-item__name">${item.name || "-"}</span><span class="gear-item__details">${item.details || ""}</span>`;
    elements.gearList.appendChild(entry);
  });
}

function renderShop() {
  elements.shopGrid.innerHTML = "";
  state.config.shop.forEach((item) => {
    const card = document.createElement("article");
    card.className = "shop-card";
    card.innerHTML = `
      <span class="shop-card__name">${item.name || "-"}</span>
      <span class="shop-card__description">${item.description || ""}</span>
      <div class="shop-card__footer">
        <span class="shop-card__price">${Number(item.price) || 0} pkt</span>
        <button class="secondary-button" type="button">Kup</button>
      </div>
    `;
    card.querySelector("button").addEventListener("click", () => handlePurchase(item.name, Number(item.price) || 0));
    elements.shopGrid.appendChild(card);
  });
}

function renderAccountState() {
  const user = getCurrentUser();
  if (!user || !state.sessionUser) {
    elements.accountName.textContent = "Gosc";
    elements.accountPoints.textContent = "0";
    elements.accountStreak.textContent = "0";
    elements.claimRewardButton.disabled = false;
    return;
  }

  elements.accountName.textContent = `@${user.twitchLogin}`;
  elements.accountPoints.textContent = String(user.points);
  elements.accountStreak.textContent = String(user.streak);
  elements.claimRewardButton.disabled = user.lastClaimDate === getTodayKey();
}

function handleClaimReward() {
  const user = getCurrentUser();
  if (!user) {
    setMessage(elements.rewardMessage, "Najpierw zaloguj sie przez Twitch.", true);
    return;
  }

  const today = getTodayKey();
  if (user.lastClaimDate === today) {
    setMessage(elements.rewardMessage, "Dzisiejsza nagroda jest juz odebrana.", true);
    return;
  }

  const yesterday = getDateKeyWithOffset(-1);
  user.streak = user.lastClaimDate === yesterday ? user.streak + 1 : 1;
  user.lastClaimDate = today;
  user.points += Number(state.config.dailyReward) || 0;
  saveUsers();
  renderAccountState();
  renderPage();
  setMessage(elements.rewardMessage, `Odebrano ${state.config.dailyReward} punktow. Seria: ${user.streak} dni.`);
}

function handleLogout(clearMessage = true) {
  state.sessionUser = null;
  saveSession();
  window.clearInterval(window.__twitchValidationTimer);
  renderAccountState();
  if (clearMessage) setMessage(elements.rewardMessage, "Wylogowano z konta Twitch.");
}

function handlePurchase(itemName, itemPrice) {
  const user = getCurrentUser();
  if (!user) {
    setMessage(elements.rewardMessage, "Zaloguj sie przez Twitch, aby kupowac nagrody.", true);
    return;
  }
  if (user.points < itemPrice) {
    setMessage(elements.rewardMessage, "Masz za malo punktow.", true);
    return;
  }

  user.points -= itemPrice;
  user.purchases.push({ itemName, price: itemPrice, purchasedAt: new Date().toISOString() });
  saveUsers();
  renderAccountState();
  setMessage(elements.rewardMessage, `Kupiono: ${itemName}.`);
}

function getCurrentUser() {
  if (!state.sessionUser?.profileKey) return null;
  return state.users[state.sessionUser.profileKey] || null;
}

function getViewerKey(userId, login) {
  return `${userId}:${login}`;
}

function startCountdownTimer() {
  window.clearInterval(window.__streamCountdownTimer);
  window.__streamCountdownTimer = window.setInterval(renderNextStreamCountdown, 1000);
}

function renderNextStreamCountdown() {
  if (!state.config) return;
  const nextStream = getManualNextStream() || getNextStreamOccurrence(state.config.schedule);
  if (!nextStream) {
    elements.nextStreamLabel.textContent = "Brak ustawionego terminu";
    elements.nextStreamStatus.textContent = "";
    elements.nextStreamStatus.style.color = "var(--muted)";
    elements.countdownDays.parentElement.parentElement.classList.remove("countdown-grid--cancelled");
    elements.nextStreamLabel.parentElement.classList.remove("countdown-panel--cancelled");
    updateCountdownDisplay(0);
    return;
  }

  elements.nextStreamLabel.textContent = `${nextStream.day} o ${nextStream.time}`;
  elements.nextStreamStatus.textContent = nextStream.statusText || "";
  elements.nextStreamStatus.style.color = nextStream.statusColor || "var(--muted)";
  const countdownGrid = elements.countdownDays.parentElement.parentElement;
  countdownGrid.classList.toggle("countdown-grid--cancelled", Boolean(nextStream.isCancelled));
  elements.nextStreamLabel.parentElement.classList.toggle("countdown-panel--cancelled", Boolean(nextStream.isCancelled));

  const remainingMs = nextStream.isCancelled ? 0 : Math.max(0, nextStream.date.getTime() - Date.now());
  updateCountdownDisplay(remainingMs);
}

function updateCountdownDisplay(remainingMs) {
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  elements.countdownDays.textContent = String(days);
  elements.countdownHours.textContent = padTime(hours);
  elements.countdownMinutes.textContent = padTime(minutes);
  elements.countdownSeconds.textContent = padTime(seconds);
}

function getNextStreamOccurrence(schedule) {
  if (!Array.isArray(schedule) || schedule.length === 0) return null;

  const now = new Date();
  const candidates = schedule
    .filter((item) => !isCancelledStream(item))
    .map((item) => buildNextScheduleDate(item, now))
    .filter(Boolean)
    .sort((a, b) => a.date - b.date);

  return candidates[0] || null;
}

function buildNextScheduleDate(item, now) {
  const targetDay = getDayIndex(item.day);
  const timeParts = parseTime(item.time);
  if (targetDay === null || !timeParts) return null;

  const candidate = new Date(now);
  candidate.setHours(timeParts.hours, timeParts.minutes, 0, 0);

  const currentDay = getMondayBasedDay(now);
  let diff = targetDay - currentDay;
  if (diff < 0 || (diff === 0 && candidate <= now)) diff += 7;
  candidate.setDate(now.getDate() + diff);

  return { day: item.day, time: item.time, date: candidate };
}

function getDayIndex(dayLabel) {
  const normalized = String(dayLabel || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const dayMap = {
    poniedzialek: 0,
    wtorek: 1,
    sroda: 2,
    czwartek: 3,
    piatek: 4,
    sobota: 5,
    niedziela: 6
  };
  return normalized in dayMap ? dayMap[normalized] : null;
}

function getMondayBasedDay(date) {
  return (date.getDay() + 6) % 7;
}

function parseTime(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

function padTime(value) {
  return String(value).padStart(2, "0");
}

function getManualNextStream() {
  const dateTime = state.config?.nextStreamDateTime;
  if (!dateTime) return null;

  const isCancelled = Boolean(state.config?.nextStreamCancelled);
  const isPostponed = Boolean(state.config?.nextStreamPostponed);
  const baseDate = new Date(dateTime);
  const postponedDate = state.config?.nextStreamPostponedTo ? new Date(state.config.nextStreamPostponedTo) : null;
  const activeDate = isPostponed && postponedDate && !Number.isNaN(postponedDate.getTime()) ? postponedDate : baseDate;

  if (Number.isNaN(activeDate.getTime())) return null;
  if (!isCancelled && activeDate.getTime() <= Date.now()) return null;

  let statusText = "";
  let statusColor = "var(--muted)";
  if (isCancelled) {
    statusText = "Status: ODWOLANY";
    statusColor = "var(--danger)";
  } else if (isPostponed && postponedDate && !Number.isNaN(postponedDate.getTime())) {
    statusText = `Status: PRZELOZONY na ${formatManualStreamTime(postponedDate)}`;
    statusColor = "var(--accent-strong)";
  }

  return {
    day: state.config.nextStreamTitle || "Najblizszy stream",
    time: formatManualStreamTime(activeDate),
    date: activeDate,
    isCancelled,
    statusText,
    statusColor
  };
}

function formatManualStreamTime(date) {
  return date.toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function isCancelledStream(item) {
  const cancelled = Array.isArray(state.config?.cancelledStreams) ? state.config.cancelledStreams : [];
  return cancelled.some((entry) => normalizeScheduleKey(entry.day, entry.time) === normalizeScheduleKey(item.day, item.time));
}

function normalizeScheduleKey(day, time) {
  return `${String(day || "").trim().toLowerCase()}|${String(time || "").trim()}`;
}

function setMessage(target, message, isError = false) {
  target.textContent = message;
  target.style.color = isError ? "var(--danger)" : "var(--accent-strong)";
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getDateKeyWithOffset(dayOffset) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  return date.toISOString().slice(0, 10);
}

function clearUrlHash() {
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
}
