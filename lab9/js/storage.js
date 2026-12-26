"use strict";

// В localStorage хранятся только id блюд: { "soup": 3, "drink": 21 }.
const ORDER_KEY = "polden-order";

function loadOrderIds() {
    try {
        const saved = JSON.parse(localStorage.getItem(ORDER_KEY));
        return saved && typeof saved === "object" ? saved : {};
    } catch {
        return {};
    }
}

function saveOrderIds(ids) {
    if (Object.keys(ids).length === 0) {
        localStorage.removeItem(ORDER_KEY);
    } else {
        localStorage.setItem(ORDER_KEY, JSON.stringify(ids));
    }
}

function clearOrderIds() {
    localStorage.removeItem(ORDER_KEY);
}
