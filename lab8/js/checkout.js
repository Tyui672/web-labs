"use strict";

const pageStatus = document.getElementById("menu-status");
const compositionGrid = document.getElementById("composition-grid");
const compositionEmpty = document.getElementById("composition-empty");
const checkoutForm = document.getElementById("order-form");
const summaryAmount = document.getElementById("order-amount");
let savedIds = loadOrderIds();

// Блюда текущего заказа: { категория: объект блюда с сервера }.
function getChosenDishes() {
    const chosenDishes = {};
    for (const [category, id] of Object.entries(savedIds)) {
        const dish = dishes.find(item => item.id === id);
        if (dish) {
            chosenDishes[category] = dish;
        }
    }
    return chosenDishes;
}

function renderSummary(chosenDishes) {
    let total = 0;
    const rows = checkoutForm.querySelectorAll("[data-order-category]");
    for (const row of rows) {
        const category = row.dataset.orderCategory;
        const dish = chosenDishes[category];
        const text = row.querySelector(".order-item-text");
        if (dish) {
            text.textContent = dish.name + " " + dish.price + " ₽";
            total += dish.price;
        } else {
            text.textContent = category === "main-course"
                ? "Не выбрано"
                : "Не выбран";
        }
    }
    summaryAmount.textContent = total + " ₽";
}

function renderComposition() {
    const chosenDishes = getChosenDishes();
    const list = Object.values(chosenDishes);
    compositionGrid.replaceChildren();
    for (const dish of list) {
        compositionGrid.append(createDishCard(dish, "Удалить"));
    }
    compositionEmpty.hidden = list.length > 0;
    renderSummary(chosenDishes);
}

// Проверка времени: при доставке ко времени оно не раньше текущего.
function getTimeError(formData) {
    if (formData.get("delivery_type") !== "by_time") {
        return "";
    }
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    if (formData.get("delivery_time") < hours + ":" + minutes) {
        return "Время доставки не может быть раньше текущего времени";
    }
    return "";
}

function buildOrderData(formData) {
    const data = {
        full_name: formData.get("full_name").trim(),
        email: formData.get("email").trim(),
        subscribe: formData.has("subscribe") ? 1 : 0,
        phone: formData.get("phone").trim(),
        delivery_address: formData.get("delivery_address").trim(),
        delivery_type: formData.get("delivery_type"),
        comment: formData.get("comment").trim(),
    };
    if (data.delivery_type === "by_time") {
        data.delivery_time = formData.get("delivery_time");
    }
    for (const [category, dish] of Object.entries(getChosenDishes())) {
        // main-course -> main_course_id, soup -> soup_id и т. д.
        data[category.replace("-", "_") + "_id"] = dish.id;
    }
    return data;
}

compositionGrid.addEventListener("click", event => {
    const button = event.target.closest(".dish-add");
    if (!button) {
        return;
    }
    const card = button.closest("[data-id]");
    delete savedIds[card.dataset.category];
    saveOrderIds(savedIds);
    renderComposition();
});

checkoutForm.addEventListener("submit", async event => {
    event.preventDefault();
    const comboError = getComboError(Object.keys(getChosenDishes()));
    if (comboError) {
        showNotification(comboError);
        return;
    }
    if (!checkoutForm.reportValidity()) {
        return;
    }
    const formData = new FormData(checkoutForm);
    const timeError = getTimeError(formData);
    if (timeError) {
        showNotification(timeError);
        return;
    }

    try {
        const orderData = buildOrderData(formData);
        const order = await apiRequest("/orders", "POST", orderData);
        clearOrderIds();
        savedIds = {};
        checkoutForm.reset();
        renderComposition();
        showNotification("Заказ № " + order.id + " оформлен. Спасибо!");
    } catch (error) {
        showNotification("Не удалось оформить заказ: " + error.message);
    }
});

loadDishes()
    .then(() => {
        renderComposition();
        pageStatus.hidden = true;
    })
    .catch(error => {
        pageStatus.textContent = "Не удалось загрузить данные о блюдах.";
        showNotification("Не удалось загрузить блюда: " + error.message);
    });
