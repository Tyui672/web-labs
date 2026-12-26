"use strict";

const ordersStatus = document.getElementById("orders-status");
const ordersTable = document.getElementById("orders-table");
const ordersBody = document.getElementById("orders-body");
const viewModal = document.getElementById("view-modal");
const viewBody = document.getElementById("view-body");
const editModal = document.getElementById("edit-modal");
const editForm = document.getElementById("edit-form");
const editTime = document.getElementById("edit-time");
const deleteModal = document.getElementById("delete-modal");
const deleteConfirm = document.getElementById("delete-confirm");

const CATEGORY_TITLES = {
    soup: "Суп",
    "main-course": "Основное блюдо",
    salad: "Салат или стартер",
    drink: "Напиток",
    dessert: "Десерт",
};
const ASAP_TEXT = "Как можно скорее (с 7:00 до 23:00)";
let orders = [];
let currentOrder = null;

function pad(number) {
    return String(number).padStart(2, "0");
}

function formatDate(value) {
    const date = new Date(String(value).replace(" ", "T"));
    return pad(date.getDate()) + "." + pad(date.getMonth() + 1) + "."
        + date.getFullYear() + " " + pad(date.getHours()) + ":"
        + pad(date.getMinutes());
}

// Пары «категория — блюдо» для заказа: soup_id -> блюдо из списка dishes.
function getOrderDishes(order) {
    const result = [];
    for (const category of Object.keys(CATEGORY_TITLES)) {
        const id = order[category.replace("-", "_") + "_id"];
        const dish = dishes.find(item => item.id === id);
        if (dish) {
            result.push({ category, dish });
        }
    }
    return result;
}

function getOrderCost(order) {
    return getOrderDishes(order).reduce((sum, item) => {
        return sum + item.dish.price;
    }, 0);
}

function formatDelivery(order) {
    if (order.delivery_type === "by_time" && order.delivery_time) {
        return order.delivery_time.slice(0, 5);
    }
    return ASAP_TEXT;
}

function createIconButton(action, icon, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "icon-button";
    button.dataset.action = action;
    button.title = label;
    button.setAttribute("aria-label", label);
    const image = document.createElement("img");
    image.src = "images/icons/" + icon + ".svg";
    image.alt = "";
    image.width = 20;
    image.height = 20;
    button.append(image);
    return button;
}

function createCell(row, text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    row.append(cell);
    return cell;
}

function renderOrders() {
    orders.sort((first, second) => {
        return new Date(String(second.created_at).replace(" ", "T"))
            - new Date(String(first.created_at).replace(" ", "T"));
    });
    ordersBody.replaceChildren();
    orders.forEach((order, index) => {
        const row = document.createElement("tr");
        row.dataset.id = order.id;
        createCell(row, index + 1);
        createCell(row, formatDate(order.created_at));
        const names = getOrderDishes(order).map(item => item.dish.name);
        createCell(row, names.join(", "));
        createCell(row, getOrderCost(order) + " ₽");
        createCell(row, formatDelivery(order));
        const actions = createCell(row, "");
        actions.className = "orders-actions";
        actions.append(
            createIconButton("view", "eye", "Подробнее"),
            createIconButton("edit", "edit", "Редактирование"),
            createIconButton("delete", "trash", "Удаление")
        );
        ordersBody.append(row);
    });
    ordersTable.hidden = orders.length === 0;
    ordersStatus.hidden = orders.length > 0;
    ordersStatus.textContent = "Заказов пока нет. Оформите первый заказ.";
}

async function loadOrders() {
    orders = await apiRequest("/orders");
    renderOrders();
}

function addRow(container, label, value) {
    const row = document.createElement("div");
    row.className = "modal-row";
    const name = document.createElement("span");
    name.className = "modal-label";
    name.textContent = label;
    const text = document.createElement("span");
    text.textContent = value;
    row.append(name, text);
    container.append(row);
}

function addHeading(container, text) {
    const heading = document.createElement("h3");
    heading.textContent = text;
    container.append(heading);
}

function addComposition(container, order) {
    for (const item of getOrderDishes(order)) {
        const title = CATEGORY_TITLES[item.category];
        const value = item.dish.name + " (" + item.dish.price + " ₽)";
        addRow(container, title, value);
    }
    const cost = document.createElement("p");
    cost.className = "modal-cost";
    cost.textContent = "Стоимость: " + getOrderCost(order) + " ₽";
    container.append(cost);
}

function openView(order) {
    viewBody.replaceChildren();
    addRow(viewBody, "Дата оформления", formatDate(order.created_at));
    addHeading(viewBody, "Доставка");
    addRow(viewBody, "Имя получателя", order.full_name);
    addRow(viewBody, "Адрес доставки", order.delivery_address);
    addRow(viewBody, "Время доставки", formatDelivery(order));
    addRow(viewBody, "Телефон", order.phone);
    addRow(viewBody, "Email", order.email);
    if (order.comment) {
        addHeading(viewBody, "Комментарий");
        const comment = document.createElement("p");
        comment.textContent = order.comment;
        viewBody.append(comment);
    }
    addHeading(viewBody, "Состав заказа");
    addComposition(viewBody, order);
    viewModal.showModal();
}

function updateEditTime() {
    const byTime = editForm.elements["edit-scheduled"].checked;
    editTime.disabled = !byTime;
    editTime.required = byTime;
}

function openEdit(order) {
    editForm.reset();
    const dateText = formatDate(order.created_at);
    document.getElementById("edit-date").textContent = dateText;
    editForm.elements.full_name.value = order.full_name;
    editForm.elements.delivery_address.value = order.delivery_address;
    editForm.elements.delivery_type.value = order.delivery_type;
    editTime.value = order.delivery_time
        ? order.delivery_time.slice(0, 5)
        : "";
    editForm.elements.phone.value = order.phone;
    editForm.elements.email.value = order.email;
    editForm.elements.comment.value = order.comment || "";
    const composition = document.getElementById("edit-composition");
    composition.replaceChildren();
    addComposition(composition, order);
    updateEditTime();
    editModal.showModal();
}

ordersBody.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) {
        return;
    }
    const id = Number(button.closest("tr").dataset.id);
    currentOrder = orders.find(order => order.id === id);
    if (button.dataset.action === "view") {
        openView(currentOrder);
    } else if (button.dataset.action === "edit") {
        openEdit(currentOrder);
    } else {
        deleteModal.showModal();
    }
});

// Крестик, «Ок» и «Отмена» закрывают своё окно.
for (const modal of [viewModal, editModal, deleteModal]) {
    modal.addEventListener("click", event => {
        if (event.target.closest("[data-close]")) {
            modal.close();
        }
    });
}

editForm.addEventListener("change", updateEditTime);

editForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!editForm.reportValidity()) {
        return;
    }
    const formData = new FormData(editForm);
    const data = {
        full_name: formData.get("full_name").trim(),
        email: formData.get("email").trim(),
        phone: formData.get("phone").trim(),
        delivery_address: formData.get("delivery_address").trim(),
        delivery_type: formData.get("delivery_type"),
        comment: formData.get("comment").trim(),
    };
    if (data.delivery_type === "by_time") {
        data.delivery_time = formData.get("delivery_time");
    }
    try {
        await apiRequest("/orders/" + currentOrder.id, "PUT", data);
        editModal.close();
        showNotification("Заказ успешно изменён");
        await loadOrders();
    } catch (error) {
        showNotification("Не удалось изменить заказ: " + error.message);
    }
});

deleteConfirm.addEventListener("click", async () => {
    try {
        await apiRequest("/orders/" + currentOrder.id, "DELETE");
        deleteModal.close();
        showNotification("Заказ успешно удалён");
        await loadOrders();
    } catch (error) {
        showNotification("Не удалось удалить заказ: " + error.message);
    }
});

loadDishes()
    .then(loadOrders)
    .catch(error => {
        ordersStatus.textContent = "Не удалось загрузить заказы.";
        showNotification("Не удалось загрузить заказы: " + error.message);
    });
