"use strict";

// Точка входа страницы «Собрать ланч»: загрузка меню и первая отрисовка.
const menuStatus = document.getElementById("menu-status");

loadDishes()
    .then(() => {
        renderMenu();
        updateMenuState();
        menuStatus.hidden = true;
    })
    .catch(error => {
        menuStatus.textContent = "Меню не загрузилось. Обновите страницу.";
        showNotification("Не удалось загрузить меню: " + error.message);
    });
