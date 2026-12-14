 const SUPABASE_URL = "https://YOUR_PROJECT_ID.supabase.co";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";

const hasSupabaseConfig =
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes("YOUR_PROJECT_ID") &&
  !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY") &&
  window.supabase &&
  typeof window.supabase.createClient === "function";

const supabaseClient = hasSupabaseConfig
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const roleInfo = {
  Admin: "Full access to inventory, POS, staff, delete actions, and profit & loss reports.",
  Manager: "Oversees daily sales, stock movement, receipts, and shift reports (Delete restricted to Admin).",
  Storekeeper: "Manages stock entry (Stock In), stock exit (Stock Out), and low-stock items (Delete restricted to Admin)."
};

let currentRole = localStorage.getItem("ravena_role") || "Admin";
let inventory = JSON.parse(localStorage.getItem("ravena_inventory") || "{}");
let sales = JSON.parse(localStorage.getItem("ravena_sales") || "[]");

function setRole(role, btn) {
  currentRole = role;
  localStorage.setItem("ravena_role", currentRole);

  document.querySelectorAll(".role-btn").forEach(b => {
    b.classList.toggle("active", b.textContent.trim() === role);
  });

  document.getElementById("roleDescription").innerHTML =
    `Current role: <strong>${role}</strong> — ${roleInfo[role]}`;

  renderInventory();
  renderSalesSummary();
}

async function syncInventoryItemToSupabase(name, data) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient
    .from("inventory_items")
    .upsert(
      {
        item_name: name,
        quantity: data.qty,
        unit_cost: data.unitCost,
        updated_at: new Date().toISOString()
      },
      { onConflict: "item_name" }
    );

  if (error) console.error("Supabase inventory sync error:", error.message);
}

async function deleteInventoryItemFromSupabase(name) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient
    .from("inventory_items")
    .delete()
    .eq("item_name", name);

  if (error) console.error("Supabase delete item error:", error.message);
}

async function saveSaleToSupabase(saleRecord) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient
    .from("sales")
    .insert({
      receipt_number: saleRecord.receiptNumber,
      item_name: saleRecord.item,
      qty_sold: saleRecord.qty,
      unit_price: saleRecord.price,
      total_amount: saleRecord.total,
      cost_amount: saleRecord.costTotal,
      profit_amount: saleRecord.total - saleRecord.costTotal,
      sold_by_role: currentRole
    });

  if (error) console.error("Supabase save sale error:", error.message);
}

async function deleteSaleFromSupabase(sale) {
  if (!supabaseClient) return;
  let query = supabaseClient.from("sales").delete();
  query = sale.receiptNumber
    ? query.eq("receipt_number", sale.receiptNumber)
    : query.eq("id", sale.id);

  const { error } = await query;
  if (error) console.error("Supabase delete sale error:", error.message);
}

async function loadFromSupabase() {
  if (!supabaseClient) {
    renderInventory();
    renderSalesSummary();
    return;
  }

  const { data: invData, error: invError } = await supabaseClient
    .from("inventory_items")
    .select("*")
    .order("item_name", { ascending: true });

  if (!invError && Array.isArray(invData)) {
    const formattedInv = {};
    invData.forEach(row => {
      formattedInv[row.item_name] = {
        qty: Number(row.quantity) || 0,
        unitCost: Number(row.unit_cost) || 0
      };
    });
    inventory = formattedInv;
    localStorage.setItem("ravena_inventory", JSON.stringify(inventory));
  }

  const { data: salesData, error: salesError } = await supabaseClient
    .from("sales")
    .select("*")
    .order("id", { ascending: true });

  if (!salesError && Array.isArray(salesData)) {
    sales = salesData.map((s, idx) => ({
      id: s.id || idx + 1,
      receiptNumber: s.receipt_number || `RCP-${s.id || idx + 1}`,
      date: s.created_at ? new Date(s.created_at).toLocaleString() : new Date().toLocaleString(),
      item: s.item_name,
      qty: Number(s.qty_sold) || 0,
      price: Number(s.unit_price) || 0,
      total: Number(s.total_amount) || 0,
      costTotal: Number(s.cost_amount) || 0
    }));
    localStorage.setItem("ravena_sales", JSON.stringify(sales));
  }

  renderInventory();
  renderSalesSummary();
}

async function deleteInventoryItem(name) {
  if (currentRole !== "Admin") {
    alert("Access denied: Only Admin can delete items from inventory.");
    return;
  }
  if (!confirm(`Are you sure you want to delete "${name}" from inventory?`)) return;

  delete inventory[name];
  renderInventory();
  await deleteInventoryItemFromSupabase(name);
}

async function deleteSaleRecord(saleId) {
  if (currentRole !== "Admin") {
    alert("Access denied: Only Admin can delete sales records.");
    return;
  }
  const targetSale = sales.find(s => s.id === saleId);
  if (!targetSale) return;
  if (!confirm(`Are you sure you want to delete Receipt #${targetSale.receiptNumber || saleId}?`)) return;

  sales = sales.filter(s => s.id !== saleId);
  renderSalesSummary();
  await deleteSaleFromSupabase(targetSale);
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
    <strong>Receipt #${sale.receiptNumber || sale.id}</strong> | Date: ${sale.date}<br/>
    Item: <strong>${sale.item}</strong> &times; ${sale.qty} @ ${sale.price.toLocaleString()} RWF<br/>
    <strong>Total Paid: ${sale.total.toLocaleString()} RWF</strong>
  `;
}

function renderSalesSummary() {
  const totalRevenue = sales.reduce((sum, s) => sum + s.total, 0);
  const totalCost = sales.reduce((sum, s) => sum + (s.costTotal || 0), 0);
  const netPnl = totalRevenue - totalCost;
  const isAdmin = currentRole === "Admin";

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
    const safeSale = encodeURIComponent(JSON.stringify(sale));
    tr.innerHTML = `
      <td>#${sale.receiptNumber || sale.id}</td>
      <td>${sale.date}</td>
      <td>${sale.item}</td>
      <td>${sale.qty}</td>
      <td>${sale.total.toLocaleString()}</td>
      <td class="${profit >= 0 ? "profit-text" : "loss-text"}">${profit >= 0 ? "+" : ""}${profit.toLocaleString()}</td>
      <td class="no-print">
        <div class="btn-group">
          <button type="button" class="btn-small" onclick="showReceipt(JSON.parse(decodeURIComponent('${safeSale}')))">View</button>
          <button type="button" class="btn-delete" ${isAdmin ? "" : "disabled"} onclick="deleteSaleRecord(${sale.id})">Delete</button>
        </div>
      </td>
    `;
    historyBody.appendChild(tr);
  });

  localStorage.setItem("ravena_sales", JSON.stringify(sales));
}

function renderInventory() {
  const tbody = document.getElementById("inventoryBody");
  tbody.innerHTML = "";
  const entries = Object.entries(inventory);
  const isAdmin = currentRole === "Admin";

  let totalQty = 0;
  let lowCount = 0;

  entries.forEach(([name, data]) => {
    const qty = data.qty || 0;
    const unitCost = data.unitCost || 0;
    totalQty += qty;
    const isLow = qty <= 5;
    if (isLow) lowCount++;

    const tr = document.createElement("tr");
    const safeName = encodeURIComponent(name);
    tr.innerHTML = `
      <td>${name}</td>
      <td>${qty}</td>
      <td>${unitCost.toLocaleString()} RWF</td>
      <td><span class="${isLow ? "low-badge" : "ok-badge"}">${isLow ? "Low Stock" : "In Stock"}</span></td>
      <td>
        <button type="button" class="btn-delete" ${isAdmin ? "" : "disabled"} onclick="deleteInventoryItem(decodeURIComponent('${safeName}'))">Delete</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById("stockCount").textContent = totalQty;
  document.getElementById("lowStockCount").textContent = `${lowCount} Items`;
  localStorage.setItem("ravena_inventory", JSON.stringify(inventory));
  updatePosDropdown();
}

function downloadCsv(filename, rows) {
  const csvContent = rows
    .map(row => row.map(cell => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function exportInventoryExcel() {
  const rows = [
    ["RAVENAKICHEN - Stock Report"],
    ["Generated On", new Date().toLocaleString()],
    ["Item", "Remaining Qty", "Unit Cost (RWF)", "Total Stock Value (RWF)", "Status"]
  ];

  Object.entries(inventory).forEach(([name, data]) => {
    const qty = data.qty || 0;
    const unitCost = data.unitCost || 0;
    const status = qty <= 5 ? "Low Stock" : "In Stock";
    rows.push([name, qty, unitCost, qty * unitCost, status]);
  });

  downloadCsv("RAVENAKICHEN_Stock_Report.csv", rows);
}

function exportSalesExcel() {
  const totalRevenue = sales.reduce((sum, s) => sum + s.total, 0);
  const totalCost = sales.reduce((sum, s) => sum + (s.costTotal || 0), 0);
  const netPnl = totalRevenue - totalCost;

  const rows = [
    ["RAVENAKICHEN - Sales & Profit/Loss Report"],
    ["Generated On", new Date().toLocaleString()],
    ["Sales Revenue (RWF)", totalRevenue],
    ["Estimated Cost (RWF)", totalCost],
    ["Net Profit / Loss (RWF)", netPnl],
    [],
    ["Receipt #", "Date", "Item", "Qty", "Unit Price (RWF)", "Total (RWF)", "Cost (RWF)", "Profit/Loss (RWF)"]
  ];

  sales.forEach(s => {
    const cost = s.costTotal || 0;
    rows.push([s.receiptNumber || s.id, s.date, s.item, s.qty, s.price, s.total, cost, s.total - cost]);
  });

  downloadCsv("RAVENAKICHEN_Sales_PnL_Report.csv", rows);
}

function exportPdfReport() {
  window.print();
}

document.getElementById("stockForm").addEventListener("submit", async function(e) {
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
  let updatedItem;

  if (type === "IN") {
    updatedItem = {
      qty: current.qty + qty,
      unitCost: unitCost > 0 ? unitCost : current.unitCost
    };
  } else {
    if (qty > current.qty) {
      alert(`Not enough stock for ${name}. Available: ${current.qty}`);
      return;
    }
    updatedItem = {
      qty: current.qty - qty,
      unitCost: current.unitCost
    };
  }

  inventory[name] = updatedItem;
  nameInput.value = "";
  qtyInput.value = "";
  costInput.value = "";
  renderInventory();

  await syncInventoryItemToSupabase(name, updatedItem);
});

document.getElementById("posForm").addEventListener("submit", async function(e) {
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

  const updatedItem = {
    qty: current.qty - qty,
    unitCost: current.unitCost
  };
  inventory[item] = updatedItem;

  const total = qty * price;
  const costTotal = qty * (current.unitCost || 0);
  const nextId = sales.length > 0 ? Math.max(...sales.map(s => Number(s.id) || 0)) + 1 : 1;

  const saleRecord = {
    id: nextId,
    receiptNumber: `RCP-${Date.now()}`,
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

  await syncInventoryItemToSupabase(item, updatedItem);
  await saveSaleToSupabase(saleRecord);
  await loadFromSupabase();
});

setRole(currentRole, document.querySelector(".role-btn"));
loadFromSupabase();