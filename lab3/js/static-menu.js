"use strict";

const staticMenu = document.querySelector(".menu-main");
staticMenu.addEventListener("click", event => {
  const button = event.target.closest(".dish-add");
  if (!button) return;
  const field = document.getElementById("static-" + button.dataset.category);
  field.value = button.dataset.keyword;
  field.focus();
});
