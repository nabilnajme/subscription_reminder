const STORAGE_KEY = "subscription-tracker-items";
const REMINDER_DAYS = 2;

const form = document.querySelector("#subscriptionForm");
const nameInput = document.querySelector("#nameInput");
const dateInput = document.querySelector("#dateInput");
const priceInput = document.querySelector("#priceInput");
const notesInput = document.querySelector("#notesInput");
const list = document.querySelector("#subscriptionList");
const emptyState = document.querySelector("#emptyState");
const soonCount = document.querySelector("#soonCount");
const notificationButton = document.querySelector("#notificationButton");
const clearExpiredButton = document.querySelector("#clearExpiredButton");
const themeButton = document.querySelector("#themeButton");
const tabs = document.querySelectorAll(".tab");

let subscriptions = [];
let activeFilter = "all";
let apiAvailable = false;

init();
initTheme();

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const subscription = {
    id: createId(),
    name: nameInput.value.trim(),
    finalDate: dateInput.value,
    price: priceInput.value ? Number(priceInput.value) : null,
    notes: notesInput.value.trim(),
    createdAt: new Date().toISOString(),
  };

  subscriptions = [...subscriptions, subscription];
  await saveSubscriptions();
  form.reset();
  dateInput.min = formatDate(new Date());
  render();
  showDueSoonNotification();
});

list.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-id]");

  if (!button) {
    return;
  }

  subscriptions = subscriptions.filter(
    (subscription) => subscription.id !== button.dataset.deleteId,
  );
  await saveSubscriptions();
  render();
});

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    activeFilter = tab.dataset.filter;
    tabs.forEach((item) => item.classList.toggle("is-active", item === tab));
    render();
  });
});

notificationButton.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    notificationButton.textContent = "Browser notifications unavailable";
    return;
  }

  const permission = await Notification.requestPermission();
  notificationButton.textContent =
    permission === "granted" ? "Browser notifications enabled" : "Notifications blocked";

  if (permission === "granted") {
    showDueSoonNotification(true);
  }
});

clearExpiredButton.addEventListener("click", async () => {
  subscriptions = subscriptions.filter(
    (subscription) => getDaysRemaining(subscription.finalDate) >= 0,
  );
  await saveSubscriptions();
  render();
});

themeButton.addEventListener("click", () => {
  const nextTheme = document.body.dataset.theme === "light" ? "dark" : "light";
  setTheme(nextTheme);
});

async function init() {
  dateInput.min = formatDate(new Date());
  subscriptions = await loadSubscriptions();
  await migrateLocalStorageIfNeeded();
  render();
  showDueSoonNotification();
}

function render() {
  const sorted = [...subscriptions].sort((a, b) => {
    const aDays = getDaysRemaining(a.finalDate);
    const bDays = getDaysRemaining(b.finalDate);
    return aDays - bDays;
  });

  const filtered = sorted.filter((subscription) => {
    const days = getDaysRemaining(subscription.finalDate);

    if (activeFilter === "soon") {
      return days >= 0 && days <= REMINDER_DAYS;
    }

    if (activeFilter === "expired") {
      return days < 0;
    }

    return true;
  });

  const dueSoonCount = subscriptions.filter((subscription) => {
    const days = getDaysRemaining(subscription.finalDate);
    return days >= 0 && days <= REMINDER_DAYS;
  }).length;

  soonCount.textContent = String(dueSoonCount);
  list.innerHTML = filtered.map(createSubscriptionCard).join("");
  emptyState.classList.toggle("is-visible", filtered.length === 0);
}

function createSubscriptionCard(subscription) {
  const days = getDaysRemaining(subscription.finalDate);
  const state = getSubscriptionState(days);
  const price = subscription.price !== null ? `$${subscription.price.toFixed(2)}` : "";
  const notes = subscription.notes ? escapeHtml(subscription.notes) : "No notes";
  const meta = [price, notes].filter(Boolean).join(" - ");

  return `
    <article class="subscription-card ${state.className}">
      <div class="subscription-main">
        <h2 class="subscription-title">
          <span>${escapeHtml(subscription.name)}</span>
          <span class="badge ${state.className}">${state.label}</span>
        </h2>
        <p class="subscription-meta">${meta}</p>
      </div>
      <div class="date-block">
        <strong>${formatReadableDate(subscription.finalDate)}</strong>
        <span>${state.message}</span>
      </div>
      <button
        class="icon-button"
        type="button"
        data-delete-id="${subscription.id}"
        aria-label="Delete ${escapeHtml(subscription.name)}"
        title="Delete"
      >
        &times;
      </button>
    </article>
  `;
}

function getSubscriptionState(days) {
  if (days < 0) {
    return {
      className: "expired",
      label: "Expired",
      message: `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago`,
    };
  }

  if (days <= REMINDER_DAYS) {
    return {
      className: "soon",
      label: "Ending soon",
      message: days === 0 ? "Ends today" : `${days} day${days === 1 ? "" : "s"} left`,
    };
  }

  return {
    className: "active",
    label: "Active",
    message: `${days} days left`,
  };
}

function showDueSoonNotification(force = false) {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  const dueSoon = subscriptions.filter((subscription) => {
    const days = getDaysRemaining(subscription.finalDate);
    return days >= 0 && days <= REMINDER_DAYS;
  });

  if (!dueSoon.length) {
    return;
  }

  const todayKey = formatDate(new Date());
  const notificationKey = `subscription-tracker-notified-${todayKey}`;

  if (!force && localStorage.getItem(notificationKey) === "true") {
    return;
  }

  const names = dueSoon.map((subscription) => subscription.name).join(", ");
  new Notification("Subscription reminder", {
    body: `${names} ${dueSoon.length === 1 ? "is" : "are"} ending within 2 days.`,
  });
  localStorage.setItem(notificationKey, "true");
}

async function loadSubscriptions() {
  try {
    const response = await fetch("/api/subscriptions");

    if (!response.ok) {
      throw new Error("API unavailable");
    }

    apiAvailable = true;
    return await response.json();
  } catch {
    apiAvailable = false;
    return loadLocalSubscriptions();
  }
}

async function saveSubscriptions() {
  if (!apiAvailable) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subscriptions));
    return;
  }

  const response = await fetch("/api/subscriptions", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(subscriptions),
  });

  if (!response.ok) {
    apiAvailable = false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subscriptions));
  }
}

async function migrateLocalStorageIfNeeded() {
  if (!apiAvailable || subscriptions.length > 0) {
    return;
  }

  const localSubscriptions = loadLocalSubscriptions();

  if (!localSubscriptions.length) {
    return;
  }

  subscriptions = localSubscriptions;
  await saveSubscriptions();
}

function loadLocalSubscriptions() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? [];
  } catch {
    return [];
  }
}

function getDaysRemaining(dateValue) {
  const today = startOfDay(new Date());
  const finalDate = startOfDay(new Date(`${dateValue}T00:00:00`));
  const difference = finalDate.getTime() - today.getTime();

  return Math.ceil(difference / 86_400_000);
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatReadableDate(dateValue) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${dateValue}T00:00:00`));
}

function createId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function initTheme() {
  setTheme(localStorage.getItem("subscription-tracker-theme") || "dark");
}

function setTheme(theme) {
  document.body.dataset.theme = theme;
  themeButton.textContent = theme === "dark" ? "Light mode" : "Dark mode";
  localStorage.setItem("subscription-tracker-theme", theme);
}
