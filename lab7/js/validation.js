"use strict";

// Допустимые комбо (без десерта: его можно добавить к любому заказу).
const COMBOS = [
    ["soup", "main-course", "salad", "drink"],
    ["soup", "main-course", "drink"],
    ["soup", "salad", "drink"],
    ["main-course", "salad", "drink"],
    ["main-course", "drink"],
];

const MESSAGES = {
    nothing: "Ничего не выбрано. Выберите блюда для заказа",
    drink: "Выберите напиток",
    mainOrStarter: "Выберите главное блюдо/салат/стартер",
    soupOrMain: "Выберите суп или главное блюдо",
    main: "Выберите главное блюдо",
};

function isCombo(categories) {
    const picked = categories.filter(category => category !== "dessert");
    return COMBOS.some(combo => {
        return combo.length === picked.length
            && combo.every(category => picked.includes(category));
    });
}

// Возвращает текст уведомления или пустую строку, если заказ подходит.
function getComboError(categories) {
    const has = category => categories.includes(category);
    if (categories.length === 0) {
        return MESSAGES.nothing;
    }
    if (isCombo(categories)) {
        return "";
    }
    if (!has("soup") && !has("main-course") && !has("salad")) {
        return MESSAGES.main;
    }
    if (has("soup") && !has("main-course") && !has("salad")) {
        return MESSAGES.mainOrStarter;
    }
    if (has("salad") && !has("soup") && !has("main-course")) {
        return MESSAGES.soupOrMain;
    }
    return MESSAGES.drink;
}

const checkedForm = document.getElementById("order-form");

checkedForm.addEventListener("submit", event => {
    const message = getComboError([...chosen.keys()]);
    if (message) {
        event.preventDefault();
        showNotification(message);
        return;
    }
    if (!checkedForm.reportValidity()) {
        event.preventDefault();
    }
});
