"use strict";

function createDishCard(dish) {
    const card = document.createElement("div");
    card.className = "dish-card";
    card.dataset.dish = dish.keyword;
    if (dish.kind) {
        card.dataset.kind = dish.kind;
    }

    const image = document.createElement("img");
    image.src = dish.image;
    image.alt = dish.name;
    image.width = 247;
    image.height = 247;
    image.loading = "lazy";

    const price = document.createElement("p");
    price.className = "dish-price";
    price.textContent = dish.price + " ₽";
    const name = document.createElement("p");
    name.className = "dish-name";
    name.textContent = dish.name;
    const count = document.createElement("p");
    count.className = "dish-count";
    count.textContent = dish.count;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "dish-add";
    button.textContent = "Добавить";
    button.setAttribute("aria-label", "Добавить: " + dish.name);
    button.setAttribute("aria-pressed", "false");
    card.append(image, price, name, count, button);
    return card;
}

function renderMenu() {
    for (const grid of document.querySelectorAll(".dish-grid")) {
        grid.replaceChildren();
    }
    const sortedDishes = [...dishes].sort((first, second) => {
        return first.name.localeCompare(second.name, "ru");
    });
    for (const dish of sortedDishes) {
        const grid = document.getElementById("dishes-" + dish.category);
        if (grid) {
            grid.append(createDishCard(dish));
        }
    }
}
