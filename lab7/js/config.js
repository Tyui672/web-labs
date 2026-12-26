"use strict";

// Локальный стенд включается только на loopback. Не ключ СДО.
const USE_LOCAL_API = ["127.0.0.1", "localhost"].includes(location.hostname);
const DEMO_API_KEY = "00000000-0000-4000-8000-000000000001";
const POLYTECH_API_KEY = "";
const API_URL = USE_LOCAL_API
    ? "/labs/api"
    : "https://edu.std-900.ist.mospolytech.ru/labs/api";
const API_KEY = USE_LOCAL_API ? DEMO_API_KEY : POLYTECH_API_KEY;
