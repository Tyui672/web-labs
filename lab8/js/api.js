"use strict";

// Общая функция запроса к API заказов: ключ всегда в строке запроса,
// данные POST и PUT передаются в теле в формате JSON.
async function apiRequest(path, method = "GET", data = null) {
    if (!API_KEY) {
        throw new Error("не указан API-ключ. Вставьте его в js/config.js");
    }
    const url = API_URL + path + "?api_key=" + encodeURIComponent(API_KEY);
    const options = { method };
    if (data) {
        options.headers = { "Content-Type": "application/json" };
        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);
    let result = null;
    try {
        result = await response.json();
    } catch {
        result = null;
    }
    if (!response.ok || (result && result.error)) {
        const reason = result && result.error
            ? result.error
            : "сервер ответил кодом " + response.status;
        throw new Error(reason);
    }
    return result;
}
