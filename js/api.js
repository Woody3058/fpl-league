

/*
 * FPL League - Public API Client
 */

// Local development configuration. Production URL to be configured at deployment.
const API_CONFIG = Object.freeze({
    baseUrl: "http://127.0.0.1:8010/api/v1/public"
});

const API_BASE_URL = API_CONFIG.baseUrl;


async function apiGet(endpoint) {

    const url = `${API_BASE_URL}${endpoint}`;

    console.log("api.js: GET", url);

    try {

        const response = await fetch(url, {
            method: "GET",
            headers: {
                "Accept": "application/json"
            },
            credentials: "omit",
            cache: "no-store"
        });

        if (!response.ok) {

            throw new Error(
                `API request failed: HTTP ${response.status}`
            );

        }

        return await response.json();

    } catch (error) {

        console.error("api.js:", error);

        throw error;

    }

}
