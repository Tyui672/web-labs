"use strict";

// Создаёт уведомление заново при каждом вызове и удаляет его по кнопке.
function showNotification(message) {
    const oldNotice = document.querySelector(".notification");
    if (oldNotice) {
        oldNotice.remove();
    }

    const notice = document.createElement("div");
    notice.className = "notification";
    notice.setAttribute("role", "alertdialog");
    notice.setAttribute("aria-live", "assertive");

    const text = document.createElement("p");
    text.className = "notification-text";
    text.textContent = message;

    const okButton = document.createElement("button");
    okButton.type = "button";
    okButton.className = "notification-button";
    okButton.textContent = "Окей 👌";
    okButton.addEventListener("click", () => notice.remove());

    notice.append(text, okButton);
    // Если открыто модальное окно, уведомление кладём в него,
    // иначе окно перекроет уведомление.
    const host = document.querySelector("dialog[open]") || document.body;
    host.append(notice);
    okButton.focus();
}
