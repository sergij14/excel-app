import { Page } from "../core/Router/Page";
import { $ } from "../core/DOM/dom";
import { escapeHtml } from "../core/utils";
import { icon } from "../icons";

function createRecord(key) {
  const { date, tableTitle } = JSON.parse(localStorage.getItem(key));
  const timestamp = key.split(":")[1];
  return `
        <li>
          <a href="#excel/${timestamp}" class="dashboard-card">
            ${icon("table")}
            <span class="dashboard-card-text">
              <span class="dashboard-card-title">${escapeHtml(tableTitle)}</span>
              <span class="dashboard-card-date">${date}</span>
            </span>
          </a>
        </li>
  `;
}

function createRecordsTable() {
  const keys = getAllKeys();

  if (!keys.length) {
    return `<p class="dashboard-empty">There are no tables created</p>`;
  }

  return `
    <h2 class="dashboard-section-title">Your tables</h2>
    <ul class="dashboard-list">
      ${keys.map(createRecord).join("")}
    </ul>
  `;
}

function getAllKeys() {
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key.includes("excel")) {
      continue;
    }
    keys.push(key);
  }

  return keys;
}

export class DashboardPage extends Page {
  getContainer() {
    const now = new Date().getTime();
    const $container = $.create("div", "dashboard").html(`
        <header class="dashboard-header">
          <div class="dashboard-header-content">
            <h1 class="dashboard-title">${icon("table")}Excel App</h1>
            <a href="#excel/${now}" class="btn btn-primary">${icon("plus")}New table</a>
          </div>
        </header>
        <main class="dashboard-content">
          ${createRecordsTable()}
        </main>
      `);

    return $container;
  }
}
