import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getDatabase,
  ref,
  push,
  onValue,
  remove,
  update
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBY3dbiFkUH7HjVoqvovjKXhrU4GYqM5VA",
  authDomain: "task-manager-5ae0e.firebaseapp.com",
  databaseURL: "https://task-manager-5ae0e-default-rtdb.firebaseio.com",
  projectId: "task-manager-5ae0e",
  storageBucket: "task-manager-5ae0e.firebasestorage.app",
  messagingSenderId: "1056475343660",
  appId: "1:1056475343660:web:d6ffaecb78567bd47a5a89"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const invoicesRef = ref(db, "invoices");
const stockRef = ref(db, "stock");

// State
let savedStock = {};
let savedInvoices = {};

// Tab Switching
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    const targetPanel = document.getElementById(btn.dataset.target);
    if (targetPanel) targetPanel.classList.add("active");
  });
});

// ==================== STOCK MODULE ====================
const stockForm = document.getElementById("stock-form");
const stockNameInput = document.getElementById("stock-name");
const stockSkuInput = document.getElementById("stock-sku");
const stockPriceInput = document.getElementById("stock-price");
const stockQtyInput = document.getElementById("stock-qty");
const stockTbody = document.getElementById("stock-tbody");
const stockCountEl = document.getElementById("stock-count");

stockForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = stockNameInput.value.trim();
  const sku = stockSkuInput.value.trim();
  const price = Number(stockPriceInput.value) || 0;
  const qty = Number(stockQtyInput.value) || 0;

  if (!name) return;

  try {
    await push(stockRef, {
      name,
      sku,
      price,
      qty,
      updatedAt: Date.now()
    });
    stockForm.reset();
    stockQtyInput.value = 10;
  } catch (err) {
    console.error("Failed to add stock:", err);
  }
});

onValue(stockRef, (snapshot) => {
  savedStock = snapshot.val() || {};
  const entries = Object.entries(savedStock).sort((a, b) =>
    (a[1].name || "").localeCompare(b[1].name || "")
  );

  stockCountEl.textContent = `${entries.length} items`;
  stockTbody.innerHTML = "";

  if (entries.length === 0) {
    stockTbody.innerHTML = `<tr><td colspan="4">No stock items added yet.</td></tr>`;
  } else {
    for (const [id, item] of entries) {
      const tr = document.createElement("tr");
      const lowClass = Number(item.qty) <= 3 ? "low-stock" : "";

      tr.innerHTML = `
        <td>
          <strong>${item.name}</strong>
          ${item.sku ? `<div class="invoice-meta">${item.sku}</div>` : ""}
        </td>
        <td>${Number(item.price).toFixed(2)}</td>
        <td class="${lowClass}">${item.qty}</td>
        <td>
          <div class="adjust-group">
            <button type="button" class="btn-mini stock-dec" data-id="${id}">-1</button>
            <button type="button" class="btn-mini stock-inc" data-id="${id}">+1</button>
            <button type="button" class="btn-danger stock-del" data-id="${id}">X</button>
          </div>
        </td>
      `;
      stockTbody.appendChild(tr);
    }
  }

  refreshItemDropdowns();
});

stockTbody.addEventListener("click", async (e) => {
  const id = e.target.dataset.id;
  if (!id || !savedStock[id]) return;

  const currentQty = Number(savedStock[id].qty) || 0;

  if (e.target.classList.contains("stock-inc")) {
    await update(ref(db, `stock/${id}`), { qty: currentQty + 1, updatedAt: Date.now() });
  } else if (e.target.classList.contains("stock-dec")) {
    await update(ref(db, `stock/${id}`), { qty: Math.max(0, currentQty - 1), updatedAt: Date.now() });
  } else if (e.target.classList.contains("stock-del")) {
    await remove(ref(db, `stock/${id}`));
  }
});

// ==================== INVOICE MODULE ====================
const invoiceForm = document.getElementById("invoice-form");
const invoiceNoInput = document.getElementById("invoice-no");
const invoiceDateInput = document.getElementById("invoice-date");
const clientNameInput = document.getElementById("client-name");
const taxRateInput = document.getElementById("tax-rate");
const statusSelect = document.getElementById("status");
const itemsContainer = document.getElementById("items-container");
const addItemBtn = document.getElementById("add-item-btn");

const subtotalEl = document.getElementById("preview-subtotal");
const taxEl = document.getElementById("preview-tax");
const totalEl = document.getElementById("preview-total");
const invoicesListEl = document.getElementById("invoices-list");
const invoiceCountEl = document.getElementById("invoice-count");

const printSheetEl = document.getElementById("print-sheet");
const printContentEl = document.getElementById("print-content");
const printBtn = document.getElementById("print-btn");
const closePrintBtn = document.getElementById("close-print-btn");

invoiceDateInput.value = new Date().toISOString().split("T")[0];

function buildStockOptions(selectedId = "") {
  let options = `<option value="">-- Select Stock Item --</option>`;
  for (const [id, item] of Object.entries(savedStock)) {
    const selected = id === selectedId ? "selected" : "";
    options += `<option value="${id}" ${selected}>${item.name} (Avail: ${item.qty})</option>`;
  }
  return options;
}

function refreshItemDropdowns() {
  itemsContainer.querySelectorAll(".item-select").forEach((select) => {
    const currentVal = select.value;
    select.innerHTML = buildStockOptions(currentVal);
  });
}

function addLineItem() {
  const row = document.createElement("div");
  row.className = "item-row";

  row.innerHTML = `
    <select class="item-select" required>${buildStockOptions()}</select>
    <input type="number" class="item-qty" min="1" step="1" value="1" required>
    <input type="number" class="item-price" min="0" step="0.01" value="0" required>
    <button type="button" class="btn-danger remove-item-btn">X</button>
  `;

  itemsContainer.appendChild(row);
  recalculateTotals();
}

// Auto-fill price when stock item is chosen
itemsContainer.addEventListener("change", (e) => {
  if (e.target.classList.contains("item-select")) {
    const stockId = e.target.value;
    const row = e.target.closest(".item-row");
    const priceInput = row.querySelector(".item-price");

    if (stockId && savedStock[stockId]) {
      priceInput.value = Number(savedStock[stockId].price).toFixed(2);
    } else {
      priceInput.value = 0;
    }
    recalculateTotals();
  }
});

function getLineItems() {
  const rows = itemsContainer.querySelectorAll(".item-row");
  const items = [];

  rows.forEach((row) => {
    const stockId = row.querySelector(".item-select").value;
    const stockItem = savedStock[stockId];
    const desc = stockItem ? stockItem.name : "";
    const qty = Number(row.querySelector(".item-qty").value) || 0;
    const price = Number(row.querySelector(".item-price").value) || 0;

    if (stockId && desc) {
      items.push({ stockId, desc, qty, price, amount: qty * price });
    }
  });

  return items;
}

function recalculateTotals() {
  const items = getLineItems();
  const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
  const taxRate = Number(taxRateInput.value) || 0;
  const taxAmount = (subtotal * taxRate) / 100;
  const total = subtotal + taxAmount;

  subtotalEl.textContent = subtotal.toFixed(2);
  taxEl.textContent = taxAmount.toFixed(2);
  totalEl.textContent = total.toFixed(2);

  return { subtotal, taxRate, taxAmount, total };
}

addItemBtn.addEventListener("click", addLineItem);
itemsContainer.addEventListener("input", recalculateTotals);
taxRateInput.addEventListener("input", recalculateTotals);

itemsContainer.addEventListener("click", (e) => {
  if (e.target.classList.contains("remove-item-btn") && itemsContainer.children.length > 1) {
    e.target.parentElement.remove();
    recalculateTotals();
  }
});

addLineItem();

// Save Invoice & Deduct Stock
invoiceForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const items = getLineItems();
  if (items.length === 0) {
    alert("Please select at least one stock item.");
    return;
  }

  for (const item of items) {
    const available = Number(savedStock[item.stockId]?.qty) || 0;
    if (item.qty > available) {
      alert(`Not enough stock for "${item.desc}". Available: ${available}`);
      return;
    }
  }

  const totals = recalculateTotals();

  const invoiceData = {
    invoiceNo: invoiceNoInput.value.trim(),
    date: invoiceDateInput.value,
    clientName: clientNameInput.value.trim(),
    status: statusSelect.value,
    items,
    ...totals,
    createdAt: Date.now()
  };

  try {
    await push(invoicesRef, invoiceData);

    for (const item of items) {
      const currentQty = Number(savedStock[item.stockId].qty) || 0;
      await update(ref(db, `stock/${item.stockId}`), {
        qty: Math.max(0, currentQty - item.qty),
        updatedAt: Date.now()
      });
    }

    clientNameInput.value = "";
    itemsContainer.innerHTML = "";
    addLineItem();

    const match = invoiceNoInput.value.match(/^(.*?)(\d+)$/);
    if (match) {
      const nextNum = String(Number(match[2]) + 1).padStart(match[2].length, "0");
      invoiceNoInput.value = `${match[1]}${nextNum}`;
    }
  } catch (err) {
    console.error("Failed to save invoice:", err);
  }
});

onValue(invoicesRef, (snapshot) => {
  savedInvoices = snapshot.val() || {};
  const entries = Object.entries(savedInvoices).sort(
    (a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0)
  );

  invoiceCountEl.textContent = entries.length;
  invoicesListEl.innerHTML = "";

  if (entries.length === 0) {
    invoicesListEl.innerHTML = "<p>No invoices saved yet.</p>";
    return;
  }

  for (const [id, inv] of entries) {
    const card = document.createElement("div");
    card.className = "invoice-card";
    const statusClass = inv.status === "Paid" ? "status-paid" : "status-unpaid";

    card.innerHTML = `
      <div>
        <strong>${inv.invoiceNo}</strong> — ${inv.clientName}
        <div class="invoice-meta">
          ${inv.date} • <span class="${statusClass}">${inv.status}</span> • Total: <strong>${Number(inv.total).toFixed(2)}</strong>
        </div>
      </div>
      <div class="invoice-actions">
        <button type="button" class="btn-secondary toggle-status-btn" data-id="${id}">
          ${inv.status === "Paid" ? "Mark Unpaid" : "Mark Paid"}
        </button>
        <button type="button" class="btn-secondary view-btn" data-id="${id}">View / Print</button>
        <button type="button" class="btn-danger delete-inv-btn" data-id="${id}">Delete</button>
      </div>
    `;
    invoicesListEl.appendChild(card);
  }
});

invoicesListEl.addEventListener("click", async (e) => {
  const id = e.target.dataset.id;
  if (!id || !savedInvoices[id]) return;

  if (e.target.classList.contains("view-btn")) {
    openPrintableInvoice(savedInvoices[id]);
  } else if (e.target.classList.contains("toggle-status-btn")) {
    const nextStatus = savedInvoices[id].status === "Paid" ? "Unpaid" : "Paid";
    await update(ref(db, `invoices/${id}`), { status: nextStatus });
  } else if (e.target.classList.contains("delete-inv-btn")) {
    const inv = savedInvoices[id];
    // Restore deducted stock when deleting an invoice
    for (const item of inv.items || []) {
      if (item.stockId && savedStock[item.stockId]) {
        const currentQty = Number(savedStock[item.stockId].qty) || 0;
        await update(ref(db, `stock/${item.stockId}`), {
          qty: currentQty + Number(item.qty || 0),
          updatedAt: Date.now()
        });
      }
    }
    await remove(ref(db, `invoices/${id}`));
  }
});

function openPrintableInvoice(inv) {
  if (!inv) return;

  const rowsHtml = (inv.items || [])
    .map(
      (item) => `
        <tr>
          <td>${item.desc}</td>
          <td>${item.qty}</td>
          <td>${Number(item.price).toFixed(2)}</td>
          <td>${Number(item.amount).toFixed(2)}</td>
        </tr>
      `
    )
    .join("");

  printContentEl.innerHTML = `
    <div class="sheet-box">
      <h3>Invoice: ${inv.invoiceNo}</h3>
      <p><strong>Client:</strong> ${inv.clientName}<br>
      <strong>Date:</strong> ${inv.date}<br>
      <strong>Status:</strong> ${inv.status}</p>

      <table class="sheet-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Rate</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <p><strong>Subtotal:</strong> ${Number(inv.subtotal).toFixed(2)}<br>
      <strong>Tax (${inv.taxRate || 0}%):</strong> ${Number(inv.taxAmount).toFixed(2)}<br>
      <strong>Grand Total:</strong> ${Number(inv.total).toFixed(2)}</p>
    </div>
  `;

  printSheetEl.classList.remove("hidden");
}

printBtn.addEventListener("click", () => window.print());
closePrintBtn.addEventListener("click", () => printSheetEl.classList.add("hidden"));