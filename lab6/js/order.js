"use strict";

const orderForm = document.getElementById("order-form");
const orderMenu = document.querySelector(".menu-main");
const chosen = new Map();
const emptyOrder = document.getElementById("order-empty");
const orderItems = document.getElementById("order-items");
const orderTotal = document.getElementById("order-total");
const orderAmount = document.getElementById("order-amount");

function updateOrder() {
    const hasSelection = chosen.size > 0;
    emptyOrder.hidden = hasSelection;
    orderItems.hidden = !hasSelection;
    orderTotal.hidden = !hasSelection;
    let total = 0;

    for (const row of orderItems.querySelectorAll("[data-order-category]")) {
        const category = row.dataset.orderCategory;
        const dish = chosen.get(category);
        const caption = row.querySelector(".order-item-text");
        const input = row.querySelector('input[type="hidden"]');
        if (dish) {
            caption.textContent = dish.name + " — " + dish.price + " ₽";
            input.value = dish.keyword;
            input.disabled = false;
            total += dish.price;
        } else {
            caption.textContent = category === "drink"
                ? "Напиток не выбран"
                : "Блюдо не выбрано";
            input.value = "";
            input.disabled = true;
        }
    }

    orderAmount.textContent = total + " ₽";
    for (const card of orderMenu.querySelectorAll("[data-dish]")) {
        const dish = dishes.find(item => item.keyword === card.dataset.dish);
        const isSelected = chosen.get(dish.category) === dish;
        card.classList.toggle("is-selected", isSelected);
        const addButton = card.querySelector(".dish-add");
        addButton.setAttribute("aria-pressed", String(isSelected));
    }
}

orderMenu.addEventListener("click", event => {
    const button = event.target.closest(".dish-add");
    if (!button) return;
    const keyword = button.closest("[data-dish]").dataset.dish;
    const dish = dishes.find(item => item.keyword === keyword);
    if (!dish) return;
    chosen.set(dish.category, dish);
    updateOrder();
});

orderForm.addEventListener("reset", () => {
    chosen.clear();
    requestAnimationFrame(updateOrder);
});

updateOrder();
