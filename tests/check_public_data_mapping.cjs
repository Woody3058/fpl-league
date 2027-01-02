const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({
    console: {
        log() {}
    }
});

vm.runInContext(
    fs.readFileSync(
        path.join(__dirname, "..", "js", "data.js"),
        "utf8"
    ),
    context,
    { filename: "data.js" }
);

function plain(value) {
    return JSON.parse(JSON.stringify(value));
}

const timestamp = "2027-01-02T07:57:01Z";

const pending = {
    id: 119,
    season_id: 8,
    gameweek: 19,
    finished: false,
    data_checked: null,
    results_status: "pending",
    selections_last_imported_at: timestamp,
    results_last_imported_at: null
};

const published = {
    ...pending,
    id: 118,
    gameweek: 18,
    finished: true,
    data_checked: true,
    results_status: "published",
    results_last_imported_at: timestamp
};

const legacy = {
    ...pending,
    id: 117,
    gameweek: 17,
    finished: true,
    results_status: "legacy",
    selections_last_imported_at: null
};

const selection = {
    season_id: 8,
    player_id: 1,
    gameweek: 19,
    captain_element_id: 100,
    captain_name: "Haaland",
    vice_captain_element_id: 200,
    vice_captain_name: "\u00d8degaard",
    imported_at: timestamp
};

let passed = 0;

async function check(name, callback) {
    await callback();
    passed++;
    console.log(`PASS: ${name}`);
}

async function main() {

    await check("Pending gameweek metadata mapped", () => {
        assert.deepEqual(
            plain(context.mapSeasonGameweeks([pending])[0]),
            {
                id: 119,
                seasonId: 8,
                gameweek: 19,
                finished: false,
                dataChecked: null,
                resultsStatus: "pending",
                selectionsLastImportedAt: timestamp,
                resultsLastImportedAt: null
            }
        );
    });

    await check("Published gameweek metadata mapped", () => {
        const result = context.mapSeasonGameweeks(
            [published]
        )[0];

        assert.equal(result.finished, true);
        assert.equal(result.dataChecked, true);
        assert.equal(result.resultsStatus, "published");
        assert.equal(result.resultsLastImportedAt, timestamp);
    });

    await check("Legacy gameweek metadata mapped", () => {
        const result = context.mapSeasonGameweeks(
            [legacy]
        )[0];

        assert.equal(result.finished, true);
        assert.equal(result.dataChecked, null);
        assert.equal(result.resultsStatus, "legacy");
        assert.equal(result.selectionsLastImportedAt, null);
    });

    await check("Explicit false confirmation preserved", () => {
        const result = context.mapSeasonGameweeks([
            { ...pending, data_checked: false }
        ])[0];

        assert.equal(result.dataChecked, false);
    });

    await check("Optional metadata defaults to null", () => {
        const row = { ...pending };

        delete row.data_checked;
        delete row.selections_last_imported_at;
        delete row.results_last_imported_at;

        const result = context.mapSeasonGameweeks([row])[0];

        assert.equal(result.dataChecked, null);
        assert.equal(result.selectionsLastImportedAt, null);
        assert.equal(result.resultsLastImportedAt, null);
    });

    await check("Unknown publication status rejected", () => {
        for (const status of ["preview", "unknown", null]) {
            assert.throws(
                () => context.mapSeasonGameweeks([
                    { ...pending, results_status: status }
                ]),
                /Invalid publication status/
            );
        }
    });

    await check("Missing publication status rejected", () => {
        const row = { ...pending };
        delete row.results_status;

        assert.throws(
            () => context.mapSeasonGameweeks([row]),
            /Invalid publication status/
        );
    });

    await check("Invalid gameweek collections rejected", () => {
        for (const value of [null, undefined, {}, "invalid"]) {
            assert.throws(
                () => context.mapSeasonGameweeks(value),
                /Invalid season gameweek data/
            );
        }
    });

    await check("Empty gameweek collection accepted", () => {
        assert.deepEqual(
            plain(context.mapSeasonGameweeks([])),
            []
        );
    });

    await check("Original selections and Unicode names mapped", () => {
        assert.deepEqual(
            plain(context.mapGameweekSelections([selection])[0]),
            {
                seasonId: 8,
                playerId: 1,
                gameweek: 19,
                captainElementId: 100,
                captainName: "Haaland",
                viceCaptainElementId: 200,
                viceCaptainName: "\u00d8degaard",
                importedAt: timestamp
            }
        );
    });

    await check("Empty selections accepted", () => {
        assert.deepEqual(
            plain(context.mapGameweekSelections([])),
            []
        );
    });

    await check("Invalid selection collections rejected", () => {
        for (const value of [null, undefined, {}, "invalid"]) {
            assert.throws(
                () => context.mapGameweekSelections(value),
                /Invalid gameweek selections data/
            );
        }
    });

    await check("Invalid selection identifiers rejected", () => {
        for (const field of [
            "season_id",
            "player_id",
            "gameweek",
            "captain_element_id",
            "vice_captain_element_id"
        ]) {
            for (const value of [0, -1, 1.5, "1", null]) {
                assert.throws(
                    () => context.mapGameweekSelections([
                        { ...selection, [field]: value }
                    ]),
                    /Invalid selections/
                );
            }
        }
    });

    await check("Missing selection identifiers rejected", () => {
        for (const field of [
            "season_id",
            "player_id",
            "gameweek",
            "captain_element_id",
            "vice_captain_element_id"
        ]) {
            const row = { ...selection };
            delete row[field];

            assert.throws(
                () => context.mapGameweekSelections([row]),
                /Invalid selections/
            );
        }
    });

    await check("Invalid captain and vice-captain names rejected", () => {
        for (const field of [
            "captain_name",
            "vice_captain_name"
        ]) {
            for (const value of ["", "   ", null, 123]) {
                assert.throws(
                    () => context.mapGameweekSelections([
                        { ...selection, [field]: value }
                    ]),
                    /Invalid selections/
                );
            }
        }
    });

    await check("Missing captain and vice-captain names rejected", () => {
        for (const field of [
            "captain_name",
            "vice_captain_name"
        ]) {
            const row = { ...selection };
            delete row[field];

            assert.throws(
                () => context.mapGameweekSelections([row]),
                /Invalid selections/
            );
        }
    });

    await check("Duplicate selection records rejected", () => {
        assert.throws(
            () => context.mapGameweekSelections([
                selection,
                { ...selection }
            ]),
            /Duplicate gameweek selections/
        );
    });

    await check("Different players remain independent", () => {
        const result = context.mapGameweekSelections([
            selection,
            { ...selection, player_id: 2 }
        ]);

        assert.equal(result.length, 2);
    });

    await check("Different gameweeks remain independent", () => {
        const result = context.mapGameweekSelections([
            selection,
            { ...selection, gameweek: 18 }
        ]);

        assert.equal(result.length, 2);
    });

    await check("Different seasons remain independent", () => {
        const result = context.mapGameweekSelections([
            selection,
            { ...selection, season_id: 60 }
        ]);

        assert.equal(result.length, 2);
    });

    // Simulated combined public API response.

    const season = {
        id: 8,
        season_code: "2026/27",
        name: "2026/27",
        total_gameweeks: 38,
        current_gameweek: 19,
        active: true,
        max_players: 20
    };

    const payload = {
        season,
        players: [
            {
                player_id: 1,
                name: "Player A",
                display_order: 1,
                fpl_entry_id: 123,
                fpl_team_name: "Team A"
            }
        ],
        gameweeks: [legacy, published, pending],
        selections: [selection],
        scores: [
            {
                player_id: 1,
                gameweek: 18,
                gross_points: 80,
                transfer_cost: 4,
                net_points: 76,
                adjustment: 2,
                league_points: 78,
                captain_name: "Haaland",
                captain_points: 24,
                captain_multiplier: 2
            }
        ],
        periods: [
            {
                period_number: 5,
                name: "Period 5",
                start_gameweek: 17,
                end_gameweek: 20
            }
        ],
        chips: [
            {
                season_id: 8,
                player_id: 1,
                gameweek: 19,
                chip: "FH"
            }
        ],
        chip_availability: []
    };

    const requests = [];

    context.apiGet = async route => {
        requests.push(route);

        if (route === "/seasons/active") {
            return season;
        }

        if (route === "/seasons/8/data?active_only=true") {
            return payload;
        }

        throw new Error(`Unexpected API request: ${route}`);
    };

    const getAppData = () => vm.runInContext(
        "appData",
        context
    );

    await check("Combined API requests use active season", async () => {
        await context.loadSeasonData();

        assert.deepEqual(requests, [
            "/seasons/active",
            "/seasons/8/data?active_only=true"
        ]);
    });

    await check("Combined response populates all application collections", () => {
        const data = getAppData();

        assert.equal(data.season.id, 8);
        assert.equal(data.season.currentGameweek, 19);
        assert.equal(data.players.length, 1);
        assert.equal(data.gameweeks.length, 3);
        assert.equal(data.selections.length, 1);
        assert.equal(data.scores.length, 1);
        assert.equal(data.competitionPeriods.length, 1);
        assert.equal(data.chips.length, 1);
        assert.equal(data.chipAvailability.length, 0);
    });

    await check("Combined response keeps selections and scores separate", () => {
        const data = getAppData();

        assert.equal(data.selections[0].gameweek, 19);
        assert.equal(data.scores[0].gameweek, 18);
        assert.equal(data.scores[0].leaguePoints, 78);
        assert.equal(data.chips[0].gameweek, 19);
        assert.equal(data.chips[0].chip, "FH");
    });

    await check("Invalid combined response preserves previous application data", async () => {
        const before = plain(getAppData());

        payload.selections = [
            selection,
            { ...selection }
        ];

        await assert.rejects(
            () => context.loadSeasonData(),
            /Duplicate gameweek selections/
        );

        assert.deepEqual(
            plain(getAppData()),
            before
        );
    });

    assert.equal(passed, 24);

    console.log(
        `\nALL ${passed} PUBLIC DATA MAPPING TESTS PASSED`
    );
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});