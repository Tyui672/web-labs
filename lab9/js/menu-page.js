"use strict";

const menuMain = document.querySelector(".menu-main");
const checkoutPanel = document.getElementById("checkout-panel");
const checkoutAmount = document.getElementById("checkout-amount");
const checkoutLink = document.getElementById("checkout-link");
const checkoutHint = document.getElementById("checkout-hint");
let orderIds = loadOrderIds();

function findDishById(id) {
    return dishes.find(dish => dish.id === id);
}

// Перерисовывает выделение карточек и панель перехода к оформлению.
function updateMenuState() {
    const categories = [];
    let total = 0;
    for (const [category, id] of Object.entries(orderIds)) {
        const dish = findDishById(id);
        if (dish) {
            categories.push(category);
            total += dish.price;
        }
    }

    checkoutPanel.hidden = categories.length === 0;
    checkoutAmount.textContent = total + " ₽";
    const ready = isCombo(categories);
    if (ready) {
        checkoutLink.setAttribute("href", "order.html");
    } else {
        checkoutLink.removeAttribute("href");
    }
    checkoutLink.classList.toggle("is-disabled", !ready);
    checkoutLink.setAttribute("aria-disabled", String(!ready));
    checkoutHint.textContent = ready ? "" : getComboError(categories);

    for (const card of menuMain.querySelectorAll("[data-dish]")) {
        const cardId = Number(card.dataset.id);
        const isSelected = orderIds[card.dataset.category] === cardId;
        card.classList.toggle("is-selected", isSelected);
        const addButton = card.querySelector(".dish-add");
        addButton.setAttribute("aria-pressed", String(isSelected));
    }
}

menuMain.addEventListener("click", event => {
    const button = event.target.closest(".dish-add");
    if (!button) {
        return;
    }
    const dish = findDishById(Number(button.closest("[data-id]").dataset.id));
    if (!dish) {
        return;
    }
    orderIds[dish.category] = dish.id;
    saveOrderIds(orderIds);
    updateMenuState();
});
