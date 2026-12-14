const roleInfo = {
  Admin: "Full access to inventory, POS, staff, and profit & loss reports.",
  Manager: "Oversees daily sales, stock movement, receipts, and shift reports.",
  Storekeeper: "Manages stock entry (Stock In), stock exit (Stock Out), and low-stock items."
};

let inventory = JSON.parse(localStorage.getItem("ravena_inventory") || "{}");
let sales = JSON.parse(localStorage.getItem("ravena_sales") || "[]");

function setRole(role, btn) {
  document.querySelectorAll(".role-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById("roleDescription").innerHTML =
    `Current role: <strong>${role}</strong> — ${roleInfo[role]}`;
}

function updatePosDropdown() {
  const select = document.getElementById("posItemSelect");
  if (!select) return;
  select.innerHTML = `<option value="">-- Select Stock Item --</option>`;
  Object.entries(inventory).forEach(([name, data]) => {
    if (data.qty > 0) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = `${name} (${data.qty} available)`;
      select.appendChild(opt);
    }
  });
}

function showReceipt(sale) {
  const receiptDetails = document.getElementById("receiptDetails");
  if (!receiptDetails) return;
  receiptDetails.innerHTML = `
    <strong>Receipt #${sale.id}</strong> | Date: ${sale.date}<br/>
    Item: <strong>${sale.item}</strong> &times; ${sale.qty} @ ${sale.price.toLocaleString()} RWF<br/>
    <strong>Total Paid: ${sale.total.toLocaleString()} RWF</strong>
  `;
}

function renderSalesSummary() {
  const totalRevenue = sales.reduce((sum, s) => sum + s.total, 0);
  const totalCost = sales.reduce((sum, s) => sum + (s.costTotal || 0), 0);
  const netPnl = totalRevenue - totalCost;

  document.getElementById("posStatus").textContent = `${sales.length} Sales`;
  document.getElementById("totalRevenueText").textContent = `${totalRevenue.toLocaleString()} RWF`;
  document.getElementById("totalCostText").textContent = `${totalCost.toLocaleString()} RWF`;

  const netPnlEl = document.getElementById("netPnlText");
  const pnlCardEl = document.getElementById("pnlCardStatus");
  const formattedPnl = `${netPnl >= 0 ? "+" : ""}${netPnl.toLocaleString()} RWF`;

  netPnlEl.textContent = formattedPnl;
  netPnlEl.className = netPnl >= 0 ? "profit-text" : "loss-text";
  pnlCardEl.textContent = formattedPnl;

  if (sales.length === 0) {
    document.getElementById("receiptDetails").textContent = "No sale completed yet.";
  } else {
    showReceipt(sales[sales.length - 1]);
  }

  const historyBody = document.getElementById("salesHistoryBody");
  historyBody.innerHTML = "";
  [...sales].reverse().forEach(sale => {
    const profit = sale.total - (sale.costTotal || 0);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>#${sale.id}</td>
      <td>${sale.date}</td>
      <td>${sale.item}</td>
      <td>${sale.qty}</td>
      <td>${sale.total.toLocaleString()}</td>
      <td class="${profit >= 0 ? "profit-text" : "loss-text"}">${profit >= 0 ? "+" : ""}${profit.toLocaleString()}</td>
      <td><button type="button" class="btn-small" onclick='showReceipt(${JSON.stringify(sale)})'>View</button></td>
    `;
    historyBody.appendChild(tr);
  });

  localStorage.setItem("ravena_sales", JSON.stringify(sales));
}

function renderInventory() {
  const tbody = document.getElementById("inventoryBody");
  tbody.innerHTML = "";
  const entries = Object.entries(inventory);

  let totalQty = 0;
  let lowCount = 0;

  entries.forEach(([name, data]) => {
    const qty = data.qty || 0;
    const unitCost = data.unitCost || 0;
    totalQty += qty;
    const isLow = qty <= 5;
    if (isLow) lowCount++;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${name}</td>
      <td>${qty}</td>
      <td>${unitCost.toLocaleString()} RWF</td>
      <td><span class="${isLow ? "low-badge" : "ok-badge"}">${isLow ? "Low Stock" : "In Stock"}</span></td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById("stockCount").textContent = totalQty;
  document.getElementById("lowStockCount").textContent = `${lowCount} Items`;
  localStorage.setItem("ravena_inventory", JSON.stringify(inventory));
  updatePosDropdown();
}

document.getElementById("stockForm").addEventListener("submit", function(e) {
  e.preventDefault();
  const nameInput = document.getElementById("itemName");
  const typeInput = document.getElementById("movementType");
  const qtyInput = document.getElementById("itemQty");
  const costInput = document.getElementById("itemCost");

  const name = nameInput.value.trim();
  const type = typeInput.value;
  const qty = parseInt(qtyInput.value, 10);
  const unitCost = parseInt(costInput.value || "0", 10);

  if (!name || isNaN(qty) || qty <= 0) return;

  const current = inventory[name] || { qty: 0, unitCost: 0 };
  if (type === "IN") {
    inventory[name] = {
      qty: current.qty + qty,
      unitCost: unitCost > 0 ? unitCost : current.unitCost
    };
  } else {
    if (qty > current.qty) {
      alert(`Not enough stock for ${name}. Available: ${current.qty}`);
      return;
    }
    inventory[name] = {
      qty: current.qty - qty,
      unitCost: current.unitCost
    };
  }

  nameInput.value = "";
  qtyInput.value = "";
  costInput.value = "";
  renderInventory();
});

document.getElementById("posForm").addEventListener("submit", function(e) {
  e.preventDefault();
  const itemSelect = document.getElementById("posItemSelect");
  const qtyInput = document.getElementById("posQty");
  const priceInput = document.getElementById("posPrice");

  const item = itemSelect.value;
  const qty = parseInt(qtyInput.value, 10);
  const price = parseInt(priceInput.value, 10);

  if (!item || isNaN(qty) || qty <= 0 || isNaN(price) || price <= 0) return;

  const current = inventory[item] || { qty: 0, unitCost: 0 };
  if (qty > current.qty) {
    alert(`Not enough ${item} in stock. Available: ${current.qty}`);
    return;
  }

  inventory[item] = {
    qty: current.qty - qty,
    unitCost: current.unitCost
  };

  const total = qty * price;
  const costTotal = qty * (current.unitCost || 0);

  const saleRecord = {
    id: sales.length + 1,
    date: new Date().toLocaleString(),
    item,
    qty,
    price,
    total,
    costTotal
  };
  sales.push(saleRecord);

  qtyInput.value = "";
  priceInput.value = "";
  renderInventory();
  renderSalesSummary();
});

renderInventory();
renderSalesSummary();