"use strict";

for (const section of document.querySelectorAll(".menu-section")) {
    const filterBar = section.querySelector(".dish-filters");
    let activeKind = "";

    filterBar.addEventListener("click", event => {
        const clicked = event.target.closest("button[data-kind]");
        if (!clicked) return;
        const kind = clicked.dataset.kind;
        activeKind = activeKind === kind ? "" : kind;

        for (const button of filterBar.querySelectorAll("button[data-kind]")) {
            const isActive = activeKind === button.dataset.kind;
            button.classList.toggle("active", isActive);
            button.setAttribute("aria-pressed", String(isActive));
        }

        for (const card of section.querySelectorAll("[data-dish]")) {
            const cardKind = card.dataset.kind;
            card.hidden = activeKind !== "" && cardKind !== activeKind;
        }
    });
}
