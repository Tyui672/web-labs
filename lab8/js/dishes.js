"use strict";

// Список блюд заполняется ответом сервера в loadDishes().
let dishes = [];

async function loadDishes() {
    const response = await fetch(API_URL + "/dishes");
    if (!response.ok) {
        throw new Error("сервер ответил кодом " + response.status);
    }
    const data = await response.json();
    if (!Array.isArray(data)) {
        throw new Error(data.error || "неожиданный ответ сервера");
    }
    dishes = data;
    return dishes;
}
