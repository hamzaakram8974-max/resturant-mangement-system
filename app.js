const publicSite = document.querySelector("#public-site");
const loginScreen = document.querySelector("#login-screen");
const welcomeScreen = document.querySelector("#admin-welcome");
const adminApp = document.querySelector("#admin-app");
const adminContent = document.querySelector("#admin-content");
const orderDialog = document.querySelector("#order-dialog");
const DATA_STORAGE_KEY = "ones-restaurant-browser-data-v1";
const SESSION_STORAGE_KEY = "ones-restaurant-browser-session";
const DEMO_ADMIN_USERNAME = "admin";
const DEMO_ADMIN_PASSWORD = "admin123";
const DEMO_ADMIN_TOKEN = "browser-only-demo-session";
let authToken = localStorage.getItem(SESSION_STORAGE_KEY) || "";
let publicFoods = [];
let welcomeTimer = null;

const moduleNames = {
    dashboard: "Dashboard",
    menu: "Menu management",
    orders: "Order management",
    inventory: "Inventory & stock",
    billing: "Billing & payment",
    customers: "Customers & tables",
    reports: "Admin & reports"
};

const moduleActions = {
    menu: [["add", "Add"], ["view", "View"], ["update", "Update"], ["delete", "Delete"]],
    orders: [["create", "Create"], ["view", "View"], ["update", "Update status"]],
    inventory: [["view", "View stock"], ["addStock", "Add stock"], ["setStock", "Set stock"], ["lowStock", "Low stock report"]],
    billing: [["generate", "Generate bill"], ["view", "View bills"]],
    customers: [["addCustomer", "Add customer"], ["viewCustomers", "View customers"], ["addTable", "Add table"], ["viewTables", "View tables"]],
    reports: [["dashboard", "Dashboard"], ["sales", "Sales report"], ["orders", "Order report"], ["inventory", "Inventory report"]]
};

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function money(value) {
    return `Rs. ${Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function emptyAppData() {
    return {
        foods: [],
        customers: [],
        tables: [],
        orders: [],
        bills: [],
        nextFoodId: 1,
        nextCustomerId: 1,
        nextOrderId: 1
    };
}

function readAppData() {
    const saved = localStorage.getItem(DATA_STORAGE_KEY);
    if (!saved) return emptyAppData();

    let data;
    try {
        data = JSON.parse(saved);
    } catch {
        throw new Error("Saved restaurant data is unreadable. Clear this site's saved data to start fresh.");
    }
    if (!data || !Array.isArray(data.foods) || !Array.isArray(data.customers) ||
        !Array.isArray(data.tables) || !Array.isArray(data.orders) ||
        !Array.isArray(data.bills) || !Number.isInteger(data.nextFoodId) ||
        !Number.isInteger(data.nextCustomerId) || !Number.isInteger(data.nextOrderId)) {
        throw new Error("Saved restaurant data has an invalid format. Clear this site's saved data to start fresh.");
    }
    return data;
}

function saveAppData(data) {
    try {
        localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
        throw new Error(`Could not save restaurant data in this browser: ${error.message}`);
    }
}

function formFields(body) {
    return Object.fromEntries(new URLSearchParams(body || ""));
}

function requiredValue(fields, name) {
    const value = fields[name];
    if (value === undefined || value === "") {
        throw new Error(`Missing required field: ${name}.`);
    }
    return value;
}

function integerField(fields, name) {
    const value = requiredValue(fields, name);
    if (!/^-?\d+$/.test(value)) throw new Error(`${name} must be a whole number.`);
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < -2147483648 || parsed > 2147483647) {
        throw new Error(`${name} must be a whole number.`);
    }
    return parsed;
}

function decimalField(fields, name) {
    const value = requiredValue(fields, name);
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) throw new Error(`${name} must be a valid number.`);
    return parsed;
}

function safeText(value, maxLength = 80) {
    return value.length > 0 && value.length <= maxLength &&
        !value.includes("|") && !/[\u0000-\u001f\u007f]/.test(value);
}

function parseFood(fields, id) {
    const name = fields.name || "";
    const category = fields.category || "";
    if (!safeText(name) || !safeText(category, 50)) {
        throw new Error("Name and category are required and must fit the menu fields.");
    }
    const price = decimalField(fields, "price");
    const stock = integerField(fields, "stock");
    if (price <= 0 || stock < 0) {
        throw new Error("Price must be greater than zero and stock cannot be negative.");
    }
    return { id, name, category, price, stock };
}

function parseId(value, message) {
    if (!/^[1-9]\d*$/.test(value)) throw new Error(message);
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id > 2147483647) throw new Error(message);
    return id;
}

function addOrder(data, customerId, foodId, quantity) {
    const customer = data.customers.find((item) => item.id === customerId);
    const food = data.foods.find((item) => item.id === foodId);
    if (!customer) throw new Error("Customer not found.");
    if (!food) throw new Error("Menu item not found.");
    if (quantity <= 0) throw new Error("Quantity must be at least one.");
    if (food.stock < quantity) throw new Error("Not enough stock for this order.");

    const order = {
        id: data.nextOrderId++,
        customerId,
        foodId,
        quantity,
        total: food.price * quantity,
        status: "Pending"
    };
    food.stock -= quantity;
    data.orders.push(order);
    return order;
}

async function api(path, options = {}, requiresAuth = true) {
    const method = options.method || "GET";
    const fields = formFields(options.body);

    if (method === "POST" && path === "/api/login") {
        if (requiredValue(fields, "username") !== DEMO_ADMIN_USERNAME ||
            requiredValue(fields, "password") !== DEMO_ADMIN_PASSWORD) {
            throw new Error("Username or password is incorrect.");
        }
        return { token: DEMO_ADMIN_TOKEN };
    }

    if (method === "GET" && path === "/api/foods") {
        return readAppData().foods;
    }

    const data = readAppData();
    if (path === "/api/public/orders" && method === "POST") {
        const name = requiredValue(fields, "customerName");
        const phone = requiredValue(fields, "phone");
        if (!safeText(name) || !safeText(phone, 30)) {
            throw new Error("Enter a valid name and phone number.");
        }
        const foodId = integerField(fields, "foodId");
        const quantity = integerField(fields, "quantity");
        const food = data.foods.find((item) => item.id === foodId);
        if (!food) throw new Error("Menu item not found.");
        if (quantity <= 0) throw new Error("Quantity must be at least one.");
        if (food.stock < quantity) throw new Error("Not enough stock for this order.");

        let customer = data.customers.find((item) => item.phone === phone);
        const customerCreated = !customer;
        if (!customer) {
            customer = { id: data.nextCustomerId++, name, phone };
            data.customers.push(customer);
        }
        const order = addOrder(data, customer.id, foodId, quantity);
        saveAppData(data);
        return { orderId: order.id, customerId: customer.id, customerCreated };
    }

    if (path.startsWith("/api/") &&
        (!requiresAuth || authToken !== DEMO_ADMIN_TOKEN)) {
        if (requiresAuth) signOut(false);
        throw new Error("Please sign in to the admin panel.");
    }

    if (method === "GET" && path === "/api/reports") {
        const completedOrders = data.orders.filter((order) => order.status === "Completed").length;
        const activeOrders = data.orders.filter((order) =>
            order.status === "Pending" || order.status === "Preparing").length;
        return {
            menuItems: data.foods.length,
            totalOrders: data.orders.length,
            activeOrders,
            completedOrders,
            lowStock: data.foods.filter((food) => food.stock <= 5).length,
            paidSales: data.bills.reduce((total, bill) => total + bill.payable, 0),
            orderValue: data.orders.reduce((total, order) =>
                total + (order.status === "Cancelled" ? 0 : order.total), 0),
            orders: data.orders,
            inventory: data.foods
        };
    }
    if (method === "POST" && path === "/api/foods") {
        const food = parseFood(fields, data.nextFoodId++);
        data.foods.push(food);
        saveAppData(data);
        return { id: food.id };
    }
    if (method === "GET" && path === "/api/customers") return data.customers;
    if (method === "POST" && path === "/api/customers") {
        const name = requiredValue(fields, "name");
        const phone = requiredValue(fields, "phone");
        if (!safeText(name) || !safeText(phone, 30)) {
            throw new Error("Enter a valid customer name and phone number.");
        }
        const customer = { id: data.nextCustomerId++, name, phone };
        data.customers.push(customer);
        saveAppData(data);
        return { id: customer.id };
    }
    if (method === "GET" && path === "/api/tables") return data.tables;
    if (method === "POST" && path === "/api/tables") {
        const capacity = integerField(fields, "capacity");
        if (capacity < 1 || capacity > 100) {
            throw new Error("Table capacity must be between 1 and 100.");
        }
        const table = { id: data.tables.length + 1, capacity };
        data.tables.push(table);
        saveAppData(data);
        return { id: table.id };
    }
    if (method === "GET" && path === "/api/orders") return data.orders;
    if (method === "POST" && path === "/api/orders") {
        const order = addOrder(
            data,
            integerField(fields, "customerId"),
            integerField(fields, "foodId"),
            integerField(fields, "quantity")
        );
        saveAppData(data);
        return { id: order.id };
    }
    if (method === "GET" && path === "/api/bills") return data.bills;
    if (method === "POST" && path === "/api/bills") {
        const orderId = integerField(fields, "orderId");
        const order = data.orders.find((item) => item.id === orderId);
        if (!order) throw new Error("Order not found.");
        if (order.status === "Cancelled") throw new Error("Cancelled orders cannot be billed.");
        if (data.bills.some((bill) => bill.orderId === orderId)) {
            throw new Error("This order has already been paid.");
        }
        const discount = decimalField(fields, "discount");
        const tax = decimalField(fields, "tax");
        const received = decimalField(fields, "received");
        const paymentMethod = requiredValue(fields, "method");
        if (discount < 0 || discount > 100 || tax < 0 || received < 0 ||
            (paymentMethod !== "Cash" && paymentMethod !== "Card")) {
            throw new Error("Check the discount, tax, payment method, and received amount.");
        }
        const payable = (order.total - order.total * discount / 100) * (1 + tax / 100);
        if (!Number.isFinite(payable) || payable < 0) {
            throw new Error("The payable amount is invalid.");
        }
        if (received < payable) {
            throw new Error("The received amount is less than the bill total.");
        }
        const bill = {
            orderId,
            customerId: order.customerId,
            subtotal: order.total,
            discount,
            tax,
            payable,
            method: paymentMethod,
            received,
            change: received - payable
        };
        data.bills.push(bill);
        saveAppData(data);
        return { orderId: bill.orderId, payable: bill.payable, change: bill.change };
    }

    const inventoryMatch = path.match(/^\/api\/inventory\/(.+)$/);
    if (method === "PUT" && inventoryMatch) {
        const foodId = parseId(inventoryMatch[1], "Invalid food ID.");
        const food = data.foods.find((item) => item.id === foodId);
        if (!food) throw new Error("Menu item not found.");
        const operation = requiredValue(fields, "operation");
        const quantity = integerField(fields, "quantity");
        if (quantity < 0 || (operation !== "add" && operation !== "set") ||
            (operation === "add" && quantity === 0)) {
            throw new Error("Choose a valid stock action and quantity.");
        }
        if (operation === "add") {
            if (quantity > 1000000 - food.stock) throw new Error("Stock quantity is too large.");
            food.stock += quantity;
        } else {
            food.stock = quantity;
        }
        saveAppData(data);
        return { updated: true };
    }

    const foodMatch = path.match(/^\/api\/foods\/(.+)$/);
    if (foodMatch) {
        const foodId = parseId(foodMatch[1], "Invalid food ID.");
        const foodIndex = data.foods.findIndex((item) => item.id === foodId);
        if (foodIndex < 0) throw new Error("Food item not found.");
        if (method === "PUT") {
            data.foods[foodIndex] = parseFood(fields, foodId);
            saveAppData(data);
            return { updated: true };
        }
        if (method === "DELETE") {
            data.foods.splice(foodIndex, 1);
            saveAppData(data);
            return { deleted: true };
        }
    }

    const orderMatch = path.match(/^\/api\/orders\/(.+)$/);
    if (method === "PUT" && orderMatch) {
        const orderId = parseId(orderMatch[1], "Invalid order ID.");
        const order = data.orders.find((item) => item.id === orderId);
        if (!order) throw new Error("Order not found.");
        const status = requiredValue(fields, "status");
        if (!["Pending", "Preparing", "Completed", "Cancelled"].includes(status)) {
            throw new Error("Choose a valid order status.");
        }
        order.status = status;
        saveAppData(data);
        return { updated: true };
    }

    throw new Error("Route not found.");
}

function formBody(values) {
    return new URLSearchParams(values).toString();
}

function showNotice(message, isError = false) {
    const notice = document.querySelector("#admin-notice");
    if (!notice) return;
    notice.textContent = message;
    notice.classList.toggle("error", isError);
}

function showLogin() {
    publicSite.classList.add("hidden");
    adminApp.classList.add("hidden");
    loginScreen.classList.remove("hidden");
    document.querySelector("#login-error").textContent = "";
    document.querySelector("#login-form [name='username']").focus();
}

function signOut(showMessage = true) {
    authToken = "";
    localStorage.removeItem(SESSION_STORAGE_KEY);
    adminApp.classList.add("hidden");
    loginScreen.classList.add("hidden");
    publicSite.classList.remove("hidden");
    if (showMessage) window.scrollTo({ top: 0, behavior: "smooth" });
}

function openAdmin() {
    if (authToken) {
        loginScreen.classList.add("hidden");
        publicSite.classList.add("hidden");
        adminApp.classList.add("hidden");
        if (welcomeTimer) window.clearTimeout(welcomeTimer);
        welcomeScreen.classList.remove("hidden", "is-leaving");
        welcomeTimer = window.setTimeout(() => {
            welcomeScreen.classList.add("is-leaving");
            welcomeTimer = window.setTimeout(() => {
                welcomeScreen.classList.add("hidden");
                welcomeScreen.classList.remove("is-leaving");
                adminApp.classList.remove("hidden");
                welcomeTimer = null;
                loadModule("dashboard");
            }, 750);
        }, 8000);
    } else {
        showLogin();
    }
}

async function loadPublicMenu() {
    const container = document.querySelector("#public-menu");
    try {
        publicFoods = await api("/api/foods", {}, false);
        if (!publicFoods.length) {
            container.innerHTML = '<p class="loading-message">Our kitchen is preparing today’s menu. Please check back soon.</p>';
            return;
        }
        container.innerHTML = publicFoods.map((food, index) => `
            <article class="dish-card">
                <div class="dish-art dish-art-${index % 4}"><span>${["✳", "❋", "✿", "❊"][index % 4]}</span><small>${escapeHtml(food.category)}</small></div>
                <div class="dish-info"><div><h3>${escapeHtml(food.name)}</h3><span class="dish-price">${money(food.price)}</span></div>
                    <p>Made fresh in our kitchen with seasonal ingredients.</p>
                    <button class="dish-order" type="button" data-order-food="${Number(food.id)}" ${food.stock <= 0 ? "disabled" : ""}>${food.stock <= 0 ? "Sold out today" : "Order this dish"} <span aria-hidden="true">→</span></button>
                </div>
            </article>
        `).join("");
        container.querySelectorAll("[data-order-food]").forEach((button) => {
            button.addEventListener("click", () => openOrderDialog(Number(button.dataset.orderFood)));
        });
    } catch (error) {
        container.innerHTML = `<p class="loading-message">Could not load the menu: ${escapeHtml(error.message)}</p>`;
    }
}

function openOrderDialog(foodId) {
    const availableFoods = publicFoods.filter((food) => food.stock > 0);
    const select = document.querySelector("#public-food-select");
    select.innerHTML = availableFoods.map((food) =>
        `<option value="${Number(food.id)}" ${food.id === foodId ? "selected" : ""}>${escapeHtml(food.name)} — ${money(food.price)}</option>`
    ).join("");
    document.querySelector("#order-error").textContent = "";
    orderDialog.showModal();
}

async function renderDashboard() {
    adminContent.innerHTML = '<div class="page-intro"><p class="eyebrow">YOUR RESTAURANT, AT A GLANCE</p><h1>Good day, Admin <em>✳</em></h1><p>Here’s what’s happening with your restaurant today.</p></div><div class="stats-grid" id="dashboard-stats"></div><div class="module-heading"><div><p class="eyebrow">YOUR WORKSPACE</p><h2>What would you like to manage?</h2></div></div><div class="module-grid" id="module-grid"></div><p class="admin-notice" id="admin-notice" role="status"></p>';
    const grid = document.querySelector("#module-grid");
    const modules = [
        ["menu", "01", "Menu management", "Manage dishes, prices, and menu stock.", "▤"],
        ["orders", "02", "Order management", "Create orders and update their progress.", "▣"],
        ["inventory", "03", "Inventory & stock", "Track current stock and low-stock dishes.", "◉"],
        ["billing", "04", "Billing & payment", "Generate bills and review paid bills.", "▧"],
        ["customers", "05", "Customers & tables", "Manage customer records and restaurant tables.", "♙"],
        ["reports", "06", "Admin & reports", "Review sales, orders, and inventory reports.", "▥"]
    ];
    grid.innerHTML = modules.map(([id, number, title, description, icon]) => `
        <button class="module-card" data-open-module="${id}" type="button">
            <span class="module-number">${number}</span><span class="module-icon">${icon}</span>
            <strong>${title}</strong><span class="module-description">${description}</span>
            <span class="module-open">Select module →</span>
        </button>
    `).join("");
    grid.querySelectorAll("[data-open-module]").forEach((button) => {
        button.addEventListener("click", () => loadModule(button.dataset.openModule));
    });

    try {
        const report = await api("/api/reports");
        document.querySelector("#dashboard-stats").innerHTML = `
            <article class="stat-card"><span class="stat-icon icon-menu">▤</span><strong>${report.menuItems}</strong><small>Menu items</small></article>
            <article class="stat-card"><span class="stat-icon icon-stock">▣</span><strong>${report.activeOrders}</strong><small>Open orders</small></article>
            <article class="stat-card"><span class="stat-icon icon-low">!</span><strong>${report.lowStock}</strong><small>Low stock items</small></article>
            <article class="stat-card"><span class="stat-icon icon-value">₹</span><strong>${money(report.paidSales)}</strong><small>Recorded sales</small></article>`;
        if (!report.menuItems && !report.totalOrders) {
            document.querySelector("#dashboard-stats").insertAdjacentHTML("afterend",
                emptyStateMarkup("No restaurant data yet", "Add your first dish to get started.", [
                    ["Add first dish", "menu", "add"]
                ]));
        }
    } catch (error) {
        showNotice(error.message, true);
    }
}

function pageHeader(eyebrow, title, subtitle) {
    return `<div class="page-intro compact"><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p>${subtitle}</p></div>`;
}

function tableMarkup(headers, rows, emptyMessage) {
    return `<div class="data-table-wrap"><table class="data-table"><thead><tr>${headers.map((header) => `<th>${header}</th>`).join("")}</tr></thead><tbody>${rows || `<tr><td class="empty-row" colspan="${headers.length}">${emptyMessage}</td></tr>`}</tbody></table></div>`;
}

function moduleShell(moduleName, number, title, subtitle, action) {
    const actions = moduleActions[moduleName];
    const selectedAction = actions.some(([id]) => id === action) ? action : "";
    const tabs = actions.map(([id, label]) => `
        <button class="module-action-tab ${id === selectedAction ? "active" : ""}" data-module-action-select="${id}" type="button">${label}</button>
    `).join("");
    const prompt = selectedAction
        ? ""
        : '<section class="module-action-prompt"><h2>Choose what you want to do</h2><p>Select one of the actions above to continue.</p></section>';
    adminContent.innerHTML = `${pageHeader(`MODULE ${number}`, title, subtitle)}<nav class="module-action-nav" aria-label="${title} actions">${tabs}</nav><div class="module-action-content" id="module-action-content">${prompt}</div><p class="admin-notice" id="admin-notice" role="status"></p>`;
    return selectedAction ? document.querySelector("#module-action-content") : null;
}

function emptyStateMarkup(title, message, actions) {
    const buttons = actions.map(([label, moduleName, action]) =>
        `<button class="button button-primary" data-go-module="${moduleName}" data-go-action="${action}" type="button">${label}</button>`
    ).join("");
    return `<section class="module-empty-state"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p><div class="form-actions">${buttons}</div></section>`;
}

async function renderMenu(action) {
    const content = moduleShell("menu", "01", "Menu management", "Choose an action to manage restaurant dishes.", action);
    if (!content) return;
    if (action === "add") {
        renderMenuForm(null);
        return;
    }

    const foods = await api("/api/foods");
    if (!foods.length) {
        content.innerHTML = emptyStateMarkup("Your menu is empty", "Add your first dish before viewing, updating, or deleting menu items.", [
            ["Add your first dish", "menu", "add"]
        ]);
        return;
    }
    if (action === "view") {
        const rows = foods.map((food) => `<tr><td>#${food.id}</td><td><strong>${escapeHtml(food.name)}</strong></td><td>${escapeHtml(food.category)}</td><td>${money(food.price)}</td><td>${food.stock}</td></tr>`).join("");
        content.innerHTML = `<section class="admin-card"><h2>Menu items</h2>${tableMarkup(["ID", "DISH", "CATEGORY", "PRICE", "STOCK"], rows, "")}</section>`;
        return;
    }
    if (action === "update") {
        const rows = foods.map((food) => `<tr><td>#${food.id}</td><td><strong>${escapeHtml(food.name)}</strong></td><td>${escapeHtml(food.category)}</td><td>${money(food.price)}</td><td><button class="table-action" data-edit-food="${food.id}" type="button">Select to update</button></td></tr>`).join("");
        content.innerHTML = `<section class="admin-card"><h2>Select a dish to update</h2>${tableMarkup(["ID", "DISH", "CATEGORY", "PRICE", "ACTION"], rows, "")}</section>`;
        content.querySelectorAll("[data-edit-food]").forEach((button) => button.addEventListener("click", () => {
            const food = foods.find((item) => item.id === Number(button.dataset.editFood));
            renderMenuForm(food);
        }));
        return;
    }
    if (action === "delete") {
        const rows = foods.map((food) => `<tr><td>#${food.id}</td><td><strong>${escapeHtml(food.name)}</strong></td><td>${escapeHtml(food.category)}</td><td>${money(food.price)}</td><td><button class="table-action danger" data-delete-food="${food.id}" type="button">Delete</button></td></tr>`).join("");
        content.innerHTML = `<section class="admin-card"><h2>Select a dish to delete</h2>${tableMarkup(["ID", "DISH", "CATEGORY", "PRICE", "ACTION"], rows, "")}</section>`;
        content.querySelectorAll("[data-delete-food]").forEach((button) => button.addEventListener("click", async () => {
            if (!window.confirm("Remove this dish from the menu?")) return;
            try {
                await api(`/api/foods/${button.dataset.deleteFood}`, { method: "DELETE" });
                await loadModule("menu", "delete");
                showNotice("Dish deleted.");
            } catch (error) {
                showNotice(error.message, true);
            }
        }));
    }
}

function renderMenuForm(food) {
    const content = document.querySelector("#module-action-content");
    const isEditing = Boolean(food);
    content.innerHTML = `<section class="admin-card"><h2>${isEditing ? "Update dish" : "Add a dish"}</h2><form id="menu-form" class="admin-form menu-form"><label class="field"><span>Dish name</span><input name="name" maxlength="80" value="${escapeHtml(food ? food.name : "")}" required></label><label class="field"><span>Category</span><input name="category" maxlength="50" value="${escapeHtml(food ? food.category : "")}" required></label><label class="field"><span>Price (Rs.)</span><input name="price" type="number" min="0.01" step="0.01" value="${food ? food.price : ""}" required></label><label class="field"><span>Stock</span><input name="stock" type="number" min="0" step="1" value="${food ? food.stock : ""}" required></label><div class="form-actions"><button class="button button-primary" type="submit">${isEditing ? "Save changes" : "Add dish"}</button>${isEditing ? '<button class="button button-outline" id="menu-cancel" type="button">Back to items</button>' : ""}</div></form></section>`;
    const form = document.querySelector("#menu-form");
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
            await api(isEditing ? `/api/foods/${food.id}` : "/api/foods", {
                method: isEditing ? "PUT" : "POST",
                body: formBody(Object.fromEntries(new FormData(form)))
            });
            await loadModule("menu", "view");
            showNotice(isEditing ? "Dish updated." : "Dish added.");
        } catch (error) {
            showNotice(error.message, true);
        }
    });
    document.querySelector("#menu-cancel")?.addEventListener("click", () => loadModule("menu", "update"));
}

async function renderOrders(action) {
    const content = moduleShell("orders", "02", "Order management", "Create orders and manage their progress.", action);
    if (!content) return;
    if (action === "create") {
        const [customers, foods] = await Promise.all([api("/api/customers"), api("/api/foods")]);
        const availableFoods = foods.filter((food) => food.stock > 0);
        if (!customers.length || !availableFoods.length) {
            const actions = [];
            if (!customers.length) actions.push(["Add a customer", "customers", "addCustomer"]);
            if (!availableFoods.length) actions.push(["Add a menu dish", "menu", "add"]);
            content.innerHTML = emptyStateMarkup("Order prerequisites needed", "Register a customer and make sure at least one menu dish has stock before creating an order.", actions);
            return;
        }
        content.innerHTML = `<section class="admin-card"><h2>Create an order</h2><form id="order-form" class="admin-form three-fields"><label class="field"><span>Customer</span><select name="customerId" required>${customers.map((customer) => `<option value="${customer.id}">${escapeHtml(customer.name)} (#${customer.id})</option>`).join("")}</select></label><label class="field"><span>Dish</span><select name="foodId" required>${availableFoods.map((food) => `<option value="${food.id}">${escapeHtml(food.name)} — ${money(food.price)} (${food.stock} left)</option>`).join("")}</select></label><label class="field"><span>Quantity</span><input name="quantity" type="number" min="1" value="1" required></label><div class="form-actions"><button class="button button-primary" type="submit">Create order</button></div></form></section>`;
        document.querySelector("#order-form").addEventListener("submit", async (event) => {
            event.preventDefault();
            try {
                await api("/api/orders", { method: "POST", body: formBody(Object.fromEntries(new FormData(event.currentTarget))) });
                await loadModule("orders", "view");
                showNotice("Order created and stock updated.");
            } catch (error) {
                showNotice(error.message, true);
            }
        });
        return;
    }

    const [orders, customers, foods] = await Promise.all([api("/api/orders"), api("/api/customers"), api("/api/foods")]);
    if (!orders.length) {
        content.innerHTML = emptyStateMarkup("No orders yet", "Create your first order to see it here.", [
            ["Create first order", "orders", "create"]
        ]);
        return;
    }
    const customerMap = new Map(customers.map((item) => [item.id, item.name]));
    const foodMap = new Map(foods.map((item) => [item.id, item.name]));
    const rows = orders.slice().reverse().map((order) => `<tr><td>#${order.id}</td><td>${escapeHtml(customerMap.get(order.customerId) || `Customer ${order.customerId}`)}</td><td>${escapeHtml(foodMap.get(order.foodId) || `Dish ${order.foodId}`)} × ${order.quantity}</td><td>${money(order.total)}</td><td>${action === "update"
        ? `<select class="status-select" data-order-status="${order.id}">${["Pending", "Preparing", "Completed", "Cancelled"].map((status) => `<option ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}</select>`
        : escapeHtml(order.status)}</td></tr>`).join("");
    content.innerHTML = `<section class="admin-card"><h2>${action === "update" ? "Select an order status to update" : "Orders"}</h2>${tableMarkup(["ORDER", "CUSTOMER", "ITEM", "TOTAL", "STATUS"], rows, "")}</section>`;
    content.querySelectorAll("[data-order-status]").forEach((select) => select.addEventListener("change", async () => {
        try {
            await api(`/api/orders/${select.dataset.orderStatus}`, { method: "PUT", body: formBody({ status: select.value }) });
            showNotice("Order status updated.");
        } catch (error) {
            showNotice(error.message, true);
        }
    }));
}

async function renderInventory(action) {
    const content = moduleShell("inventory", "03", "Inventory & stock", "View inventory, update stock, or check low-stock dishes.", action);
    if (!content) return;
    const foods = await api("/api/foods");
    if (!foods.length) {
        content.innerHTML = emptyStateMarkup("Inventory is empty", "Add your first menu dish before managing stock.", [
            ["Add your first dish", "menu", "add"]
        ]);
        return;
    }
    if (action === "addStock" || action === "setStock") {
        const operation = action === "addStock" ? "add" : "set";
        content.innerHTML = `<section class="admin-card"><h2>${operation === "add" ? "Add stock" : "Set stock quantity"}</h2><form id="stock-form" class="admin-form"><label class="field"><span>Dish</span><select name="foodId" required>${foods.map((food) => `<option value="${food.id}">${escapeHtml(food.name)} — current stock: ${food.stock}</option>`).join("")}</select></label><label class="field"><span>Quantity</span><input name="quantity" type="number" min="${operation === "add" ? 1 : 0}" required></label><div class="form-actions"><button class="button button-primary" type="submit">${operation === "add" ? "Add stock" : "Set stock"}</button></div></form></section>`;
        document.querySelector("#stock-form").addEventListener("submit", async (event) => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(event.currentTarget));
            try {
                await api(`/api/inventory/${values.foodId}`, { method: "PUT", body: formBody({ operation, quantity: values.quantity }) });
                await loadModule("inventory", action);
                showNotice("Stock updated.");
            } catch (error) {
                showNotice(error.message, true);
            }
        });
        return;
    }
    if (action === "lowStock") {
        const lowStockFoods = foods.filter((food) => food.stock <= 5);
        if (!lowStockFoods.length) {
            content.innerHTML = `<section class="module-action-prompt"><h2>No low-stock dishes</h2><p>All menu items currently have more than 5 units in stock.</p></section>`;
            return;
        }
        const rows = lowStockFoods.map((food) => `<tr><td>${escapeHtml(food.name)}</td><td>${escapeHtml(food.category)}</td><td><span class="stock-pill stock-low">${food.stock}</span></td></tr>`).join("");
        content.innerHTML = `<section class="admin-card"><h2>Low stock (5 or less)</h2>${tableMarkup(["DISH", "CATEGORY", "STOCK"], rows, "")}</section>`;
        return;
    }
    const rows = foods.map((food) => `<tr><td>${escapeHtml(food.name)}</td><td>${escapeHtml(food.category)}</td><td>${money(food.price)}</td><td>${food.stock}</td></tr>`).join("");
    content.innerHTML = `<section class="admin-card"><h2>Current stock</h2>${tableMarkup(["DISH", "CATEGORY", "PRICE", "STOCK"], rows, "")}</section>`;
}

async function renderBilling(action) {
    const content = moduleShell("billing", "04", "Billing & payment", "Generate a bill or review payment history.", action);
    if (!content) return;
    const [orders, bills] = await Promise.all([api("/api/orders"), api("/api/bills")]);
    if (action === "view") {
        if (!bills.length) {
            content.innerHTML = emptyStateMarkup("No bills recorded yet", "Generate your first bill after an order has been placed.", [
                ["Generate first bill", "billing", "generate"]
            ]);
            return;
        }
        const customers = await api("/api/customers");
        const customerMap = new Map(customers.map((customer) => [customer.id, customer.name]));
        const rows = bills.slice().reverse().map((bill) => `<tr><td>#${bill.orderId}</td><td>${escapeHtml(customerMap.get(bill.customerId) || `Customer ${bill.customerId}`)}</td><td>${money(bill.subtotal)}</td><td>${bill.discount}% / ${bill.tax}%</td><td>${escapeHtml(bill.method)}</td><td><strong>${money(bill.payable)}</strong></td></tr>`).join("");
        content.innerHTML = `<section class="admin-card"><h2>Paid bills</h2>${tableMarkup(["ORDER", "CUSTOMER", "SUBTOTAL", "DISCOUNT / TAX", "METHOD", "PAID"], rows, "")}</section>`;
        return;
    }

    const billedIds = new Set(bills.map((bill) => bill.orderId));
    const payableOrders = orders.filter((order) => order.status !== "Cancelled" && !billedIds.has(order.id));
    if (!payableOrders.length) {
        content.innerHTML = emptyStateMarkup(orders.length ? "No unpaid orders" : "No orders to bill", orders.length
            ? "Every eligible order has already been billed."
            : "Create your first order before generating a bill.", orders.length
            ? [["View paid bills", "billing", "view"]]
            : [["Create first order", "orders", "create"]]);
        return;
    }
    content.innerHTML = `<section class="admin-card"><h2>Generate a bill</h2><form id="bill-form" class="admin-form bill-form"><label class="field"><span>Unbilled order</span><select name="orderId" required>${payableOrders.map((order) => `<option value="${order.id}" data-total="${order.total}">Order #${order.id} — ${money(order.total)}</option>`).join("")}</select></label><label class="field"><span>Discount (%)</span><input name="discount" type="number" min="0" max="100" step="0.01" value="0" required></label><label class="field"><span>Tax (%)</span><input name="tax" type="number" min="0" step="0.01" value="0" required></label><label class="field"><span>Payment method</span><select name="method"><option>Cash</option><option>Card</option></select></label><label class="field"><span>Received / authorized (Rs.)</span><input name="received" type="number" min="0" step="0.01" required></label><div class="form-actions"><button class="button button-primary" type="submit">Charge &amp; create bill</button></div></form><p class="bill-preview" id="bill-preview"></p></section>`;
    const form = document.querySelector("#bill-form");
    const updatePreview = () => {
        const option = form.elements.orderId.selectedOptions[0];
        const subtotal = Number(option.dataset.total);
        const discount = Number(form.elements.discount.value || 0);
        const tax = Number(form.elements.tax.value || 0);
        const total = (subtotal - subtotal * discount / 100) * (1 + tax / 100);
        document.querySelector("#bill-preview").textContent = `Payable total: ${money(total)}`;
        if (!form.elements.received.value) form.elements.received.value = total.toFixed(2);
    };
    form.addEventListener("input", updatePreview);
    form.elements.orderId.addEventListener("change", () => {
        form.elements.received.value = "";
        updatePreview();
    });
    updatePreview();
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
            const bill = await api("/api/bills", { method: "POST", body: formBody(Object.fromEntries(new FormData(form))) });
            await loadModule("billing", "view");
            showNotice(`Payment recorded. Change due: ${money(bill.change)}.`);
        } catch (error) {
            showNotice(error.message, true);
        }
    });
}

async function renderCustomers(action) {
    const content = moduleShell("customers", "05", "Customers & tables", "Manage customer records and restaurant seating.", action);
    if (!content) return;
    if (action === "addCustomer") {
        content.innerHTML = `<section class="admin-card"><h2>Register a customer</h2><form id="customer-form" class="stack-form"><label class="field"><span>Customer name</span><input name="name" maxlength="80" required></label><label class="field"><span>Phone number</span><input name="phone" maxlength="30" required></label><button class="button button-primary" type="submit">Register customer</button></form></section>`;
        document.querySelector("#customer-form").addEventListener("submit", async (event) => {
            event.preventDefault();
            try {
                await api("/api/customers", { method: "POST", body: formBody(Object.fromEntries(new FormData(event.currentTarget))) });
                await loadModule("customers", "viewCustomers");
                showNotice("Customer registered.");
            } catch (error) {
                showNotice(error.message, true);
            }
        });
        return;
    }
    if (action === "viewCustomers") {
        const customers = await api("/api/customers");
        if (!customers.length) {
            content.innerHTML = emptyStateMarkup("No customers yet", "Add your first customer to start recording orders.", [
                ["Add first customer", "customers", "addCustomer"]
            ]);
            return;
        }
        const rows = customers.map((customer) => `<tr><td>#${customer.id}</td><td>${escapeHtml(customer.name)}</td><td>${escapeHtml(customer.phone)}</td></tr>`).join("");
        content.innerHTML = `<section class="admin-card"><h2>Customers</h2>${tableMarkup(["ID", "NAME", "PHONE"], rows, "")}</section>`;
        return;
    }
    if (action === "addTable") {
        content.innerHTML = `<section class="admin-card"><h2>Add a restaurant table</h2><form id="table-form" class="admin-form"><label class="field"><span>Seats / capacity</span><input name="capacity" type="number" min="1" max="100" required></label><button class="button button-primary" type="submit">Add table</button></form></section>`;
        document.querySelector("#table-form").addEventListener("submit", async (event) => {
            event.preventDefault();
            try {
                await api("/api/tables", { method: "POST", body: formBody(Object.fromEntries(new FormData(event.currentTarget))) });
                await loadModule("customers", "viewTables");
                showNotice("Table added.");
            } catch (error) {
                showNotice(error.message, true);
            }
        });
        return;
    }
    const tables = await api("/api/tables");
    if (!tables.length) {
        content.innerHTML = emptyStateMarkup("No tables yet", "Add your first table to set up the floor plan.", [
            ["Add first table", "customers", "addTable"]
        ]);
        return;
    }
    content.innerHTML = `<section class="admin-card"><h2>Restaurant tables</h2><div class="tables-grid">${tables.map((table) => `<article class="table-tile"><span>TABLE ${table.id}</span><strong>${table.capacity}</strong><small>${table.capacity === 1 ? "seat" : "seats"}</small></article>`).join("")}</div></section>`;
}

async function renderReports(action) {
    const content = moduleShell("reports", "06", "Admin & reports", "Select a report to review restaurant performance.", action);
    if (!content) return;
    const report = await api("/api/reports");
    if (action === "dashboard") {
        content.innerHTML = `<div class="report-cards">
            <article class="report-card"><span>Total menu items</span><strong>${report.menuItems}</strong></article>
            <article class="report-card"><span>Total orders</span><strong>${report.totalOrders}</strong></article>
            <article class="report-card"><span>Completed orders</span><strong>${report.completedOrders}</strong></article>
            <article class="report-card"><span>Sales collected</span><strong>${money(report.paidSales)}</strong></article>
            <article class="report-card"><span>Order value</span><strong>${money(report.orderValue)}</strong></article>
            <article class="report-card"><span>Low stock items (≤ 5)</span><strong>${report.lowStock}</strong></article>
        </div>`;
        return;
    }
    if (action === "sales") {
        content.innerHTML = `<div class="report-cards">
            <article class="report-card"><span>Order value (excluding cancelled orders)</span><strong>${money(report.orderValue)}</strong></article>
            <article class="report-card"><span>Sales collected from paid bills</span><strong>${money(report.paidSales)}</strong></article>
        </div>${report.totalOrders ? "" : emptyStateMarkup("No sales to report yet", "Create your first order to start tracking sales.", [
            ["Create first order", "orders", "create"]
        ])}`;
        return;
    }
    if (action === "orders") {
        if (!report.orders.length) {
            content.innerHTML = emptyStateMarkup("No orders to report", "Create your first order to see order activity here.", [
                ["Create first order", "orders", "create"]
            ]);
            return;
        }
        const rows = report.orders.map((order) => `<tr><td>#${order.id}</td><td>${escapeHtml(order.status)}</td><td>${money(order.total)}</td></tr>`).join("");
        content.innerHTML = `<section class="admin-card"><h2>Order report</h2>${tableMarkup(["ORDER", "STATUS", "VALUE"], rows, "")}</section>`;
        return;
    }
    if (!report.inventory.length) {
        content.innerHTML = emptyStateMarkup("No inventory to report", "Add your first menu dish to begin tracking stock.", [
            ["Add first dish", "menu", "add"]
        ]);
        return;
    }
    const lowStockFoods = report.inventory.filter((food) => food.stock <= 5);
    if (!lowStockFoods.length) {
        content.innerHTML = `<section class="module-action-prompt"><h2>All dishes have healthy stock</h2><p>No menu item currently has 5 or fewer units.</p></section>`;
        return;
    }
    const rows = lowStockFoods.map((food) => `<tr><td>${escapeHtml(food.name)}</td><td><span class="stock-pill stock-low">${food.stock}</span></td></tr>`).join("");
    content.innerHTML = `<section class="admin-card"><h2>Low-stock inventory report</h2>${tableMarkup(["DISH", "STOCK"], rows, "")}</section>`;
}

async function loadModule(moduleName, action = "") {
    if (!moduleNames[moduleName]) moduleName = "dashboard";
    document.querySelector("#admin-page-title").textContent = moduleNames[moduleName];
    document.querySelectorAll(".admin-nav-link").forEach((button) => {
        button.classList.toggle("active", button.dataset.module === moduleName);
    });
    try {
        if (moduleName === "dashboard") await renderDashboard();
        if (moduleName === "menu") await renderMenu(action);
        if (moduleName === "orders") await renderOrders(action);
        if (moduleName === "inventory") await renderInventory(action);
        if (moduleName === "billing") await renderBilling(action);
        if (moduleName === "customers") await renderCustomers(action);
        if (moduleName === "reports") await renderReports(action);
    } catch (error) {
        adminContent.innerHTML = `${pageHeader("WORKSPACE", "Could not load this module", "Check this browser's saved data and try again.")}<p class="admin-notice error">${escapeHtml(error.message)}</p><button class="button button-outline" id="module-retry" type="button">Try again</button>`;
        document.querySelector("#module-retry").addEventListener("click", () => loadModule(moduleName, action));
    }
}

document.querySelector("#admin-login-open").addEventListener("click", showLogin);
document.querySelector("#footer-admin-open").addEventListener("click", showLogin);
document.querySelector("#back-to-site").addEventListener("click", () => {
    loginScreen.classList.add("hidden");
    publicSite.classList.remove("hidden");
});
document.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const errorLabel = document.querySelector("#login-error");
    errorLabel.textContent = "";
    try {
        const result = await api("/api/login", {
            method: "POST",
            body: formBody(Object.fromEntries(new FormData(form)))
        }, false);
        authToken = result.token;
        localStorage.setItem(SESSION_STORAGE_KEY, authToken);
        form.reset();
        openAdmin();
    } catch (error) {
        errorLabel.textContent = error.message;
    }
});
document.querySelector("#logout-button").addEventListener("click", () => signOut());
document.querySelector("#admin-home-link").addEventListener("click", (event) => {
    event.preventDefault();
    loadModule("dashboard");
});
document.querySelector("#admin-nav").addEventListener("click", (event) => {
    const button = event.target.closest("[data-module]");
    if (button) loadModule(button.dataset.module);
});
adminContent.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-module-action-select]");
    if (actionButton) {
        const activeModule = document.querySelector(".admin-nav-link.active");
        if (activeModule) loadModule(activeModule.dataset.module, actionButton.dataset.moduleActionSelect);
        return;
    }
    const addButton = event.target.closest("[data-go-module]");
    if (addButton) loadModule(addButton.dataset.goModule, addButton.dataset.goAction);
});
document.querySelector("#close-order-dialog").addEventListener("click", () => orderDialog.close());
document.querySelector("#public-order-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const errorLabel = document.querySelector("#order-error");
    errorLabel.textContent = "";
    try {
        const result = await api("/api/public/orders", {
            method: "POST",
            body: formBody(Object.fromEntries(new FormData(form)))
        }, false);
        orderDialog.close();
        form.reset();
        window.alert(`Thank you! Your order #${result.orderId} has been placed.`);
        await loadPublicMenu();
    } catch (error) {
        errorLabel.textContent = error.message;
    }
});

document.querySelector("#admin-date").textContent = new Intl.DateTimeFormat("en", {
    weekday: "short", month: "short", day: "numeric"
}).format(new Date());
loadPublicMenu();
