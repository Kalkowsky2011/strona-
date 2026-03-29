const adminState = {
  config: null
};

const adminElements = {
  loginCard: document.getElementById("adminLoginCard"),
  adminPanel: document.getElementById("adminPanel"),
  adminLoginForm: document.getElementById("adminLoginForm"),
  adminAuthMessage: document.getElementById("adminAuthMessage"),
  adminConfigForm: document.getElementById("adminConfigForm"),
  adminSaveMessage: document.getElementById("adminSaveMessage"),
  adminLogoutButton: document.getElementById("adminLogoutButton"),
  adminReloadButton: document.getElementById("adminReloadButton"),
  socialConfigFields: document.getElementById("socialConfigFields")
};

const DEFAULT_SOCIALS = ["Twitch", "YouTube", "TikTok", "Instagram", "Discord", "Kick"];

initAdmin();

async function initAdmin() {
  renderSocialFields();
  bindAdminEvents();
  await refreshAdminSession();
}

function bindAdminEvents() {
  adminElements.adminLoginForm.addEventListener("submit", handleAdminLogin);
  adminElements.adminConfigForm.addEventListener("submit", handleConfigSave);
  adminElements.adminLogoutButton.addEventListener("click", handleAdminLogout);
  adminElements.adminReloadButton.addEventListener("click", loadAdminConfig);
}

function renderSocialFields() {
  adminElements.socialConfigFields.innerHTML = "";
  DEFAULT_SOCIALS.forEach((socialName) => {
    const wrapper = document.createElement("label");
    wrapper.innerHTML = `${socialName}<input name="social-${socialName}" type="url">`;
    adminElements.socialConfigFields.appendChild(wrapper);
  });
}

async function refreshAdminSession() {
  const response = await fetch("/api/admin/session");
  const session = await response.json();
  toggleAdminUi(Boolean(session.authenticated));
  if (session.authenticated) {
    await loadAdminConfig();
  }
}

async function handleAdminLogin(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const response = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: String(formData.get("username") || "").trim(),
      password: String(formData.get("password") || "")
    })
  });

  const result = await response.json();
  if (!response.ok) {
    setAdminMessage(adminElements.adminAuthMessage, result.error || "Nie udalo sie zalogowac.", true);
    return;
  }

  event.currentTarget.reset();
  setAdminMessage(adminElements.adminAuthMessage, "Zalogowano pomyslnie.");
  toggleAdminUi(true);
  await loadAdminConfig();
}

async function handleAdminLogout() {
  await fetch("/api/admin/logout", { method: "POST" });
  toggleAdminUi(false);
  setAdminMessage(adminElements.adminAuthMessage, "Wylogowano.");
}

async function loadAdminConfig() {
  const response = await fetch("/api/admin/config");
  if (!response.ok) {
    toggleAdminUi(false);
    setAdminMessage(adminElements.adminAuthMessage, "Sesja admina wygasla.", true);
    return;
  }

  adminState.config = await response.json();
  populateConfigForm(adminState.config);
  setAdminMessage(adminElements.adminSaveMessage, "");
}

function populateConfigForm(config) {
  const form = adminElements.adminConfigForm;
  form.streamerName.value = config.streamerName || "";
  form.tagline.value = config.tagline || "";
  form.avatarUrl.value = config.avatarUrl || "";
  form.bannerUrl.value = config.bannerUrl || "";
  form.about.value = config.about || "";
  form.donationDescription.value = config.donationDescription || "";
  form.donationUrl.value = config.donationUrl || "";
  form.contactEmail.value = config.contactEmail || "";
  form.contactDescription.value = config.contactDescription || "";
  form.dailyReward.value = config.dailyReward || 1;
  form.twitchClientId.value = config.twitchClientId || "";
  form.twitchRedirectUri.value = config.twitchRedirectUri || "";
  form.nextStreamTitle.value = config.nextStreamTitle || "";
  form.nextStreamDateTime.value = config.nextStreamDateTime || "";
  form.nextStreamCancelled.value = String(Boolean(config.nextStreamCancelled));
  form.nextStreamPostponed.value = String(Boolean(config.nextStreamPostponed));
  form.nextStreamPostponedTo.value = config.nextStreamPostponedTo || "";
  form.schedule.value = serializeLines(config.schedule || [], ["day", "time", "description"]);
  form.cancelledStreams.value = serializeLines(config.cancelledStreams || [], ["day", "time"]);
  form.gear.value = serializeLines(config.gear || [], ["name", "details"]);
  form.shop.value = serializeLines(config.shop || [], ["name", "price", "description"]);

  DEFAULT_SOCIALS.forEach((socialName) => {
    form[`social-${socialName}`].value = config.socials?.[socialName] || "";
  });
}

async function handleConfigSave(event) {
  event.preventDefault();
  const form = adminElements.adminConfigForm;

  const payload = {
    streamerName: form.streamerName.value.trim(),
    tagline: form.tagline.value.trim(),
    avatarUrl: form.avatarUrl.value.trim(),
    bannerUrl: form.bannerUrl.value.trim(),
    about: form.about.value.trim(),
    donationDescription: form.donationDescription.value.trim(),
    donationUrl: form.donationUrl.value.trim(),
    contactEmail: form.contactEmail.value.trim(),
    contactDescription: form.contactDescription.value.trim(),
    dailyReward: Math.max(1, Number(form.dailyReward.value) || 1),
    twitchClientId: form.twitchClientId.value.trim(),
    twitchRedirectUri: form.twitchRedirectUri.value.trim(),
    nextStreamTitle: form.nextStreamTitle.value.trim(),
    nextStreamDateTime: form.nextStreamDateTime.value.trim(),
    nextStreamCancelled: form.nextStreamCancelled.value === "true",
    nextStreamPostponed: form.nextStreamPostponed.value === "true",
    nextStreamPostponedTo: form.nextStreamPostponedTo.value.trim(),
    socials: DEFAULT_SOCIALS.reduce((acc, socialName) => {
      acc[socialName] = form[`social-${socialName}`].value.trim();
      return acc;
    }, {}),
    schedule: parseLineEntries(form.schedule.value, ["day", "time", "description"]),
    cancelledStreams: parseLineEntries(form.cancelledStreams.value, ["day", "time"]),
    gear: parseLineEntries(form.gear.value, ["name", "details"]),
    shop: parseLineEntries(form.shop.value, ["name", "price", "description"]).map((item) => ({
      ...item,
      price: Number(item.price) || 0
    }))
  };

  const response = await fetch("/api/admin/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const result = await response.json();
  if (!response.ok) {
    setAdminMessage(adminElements.adminSaveMessage, result.error || "Nie udalo sie zapisac zmian.", true);
    return;
  }

  adminState.config = result.config;
  setAdminMessage(adminElements.adminSaveMessage, "Zmiany zapisane na serwerze.");
}

function toggleAdminUi(isAuthenticated) {
  adminElements.loginCard.classList.toggle("hidden", isAuthenticated);
  adminElements.adminPanel.classList.toggle("hidden", !isAuthenticated);
}

function serializeLines(items, keys) {
  return items.map((item) => keys.map((key) => item[key] ?? "").join(" | ")).join("\n");
}

function parseLineEntries(rawValue, keys) {
  return rawValue
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const values = line.split("|").map((part) => part.trim());
      return keys.reduce((acc, key, index) => {
        acc[key] = values[index] || "";
        return acc;
      }, {});
    });
}

function setAdminMessage(target, message, isError = false) {
  target.textContent = message;
  target.style.color = isError ? "var(--danger)" : "var(--accent-strong)";
}
