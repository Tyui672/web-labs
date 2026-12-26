"use strict";

const deliveryForm = document.getElementById("order-form");
const plannedDelivery = document.getElementById("scheduled");
const deliveryTime = document.getElementById("delivery-time");

function updateDeliveryTime() {
    deliveryTime.disabled = !plannedDelivery.checked;
    deliveryTime.required = plannedDelivery.checked;
}

deliveryForm.addEventListener("change", updateDeliveryTime);
deliveryForm.addEventListener("reset", () => {
    requestAnimationFrame(updateDeliveryTime);
});
updateDeliveryTime();
