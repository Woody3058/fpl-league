
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({});

const utilsPath = path.join(
    __dirname,
    "..",
    "js",
    "utils.js"
);

vm.runInContext(
    fs.readFileSync(utilsPath, "utf8"),
    context,
    { filename: utilsPath }
);

const { buildSeasonChipSummary } = context;


// ===================== TEST FIXTURES ==========================

const players = [
    { id: 1, name: "Carl" },
    { id: 2, name: "Paul" }
];

const availability = [
    { chip: "BB", chipSet: 1, startGameweek: 1, endGameweek: 19 },
    { chip: "FH", chipSet: 1, startGameweek: 2, endGameweek: 19 },
    { chip: "TC", chipSet: 1, startGameweek: 1, endGameweek: 19 },
    { chip: "WC", chipSet: 1, startGameweek: 2, endGameweek: 19 },
    { chip: "BB", chipSet: 2, startGameweek: 20, endGameweek: 38 },
    { chip: "FH", chipSet: 2, startGameweek: 20, endGameweek: 38 },
    { chip: "TC", chipSet: 2, startGameweek: 20, endGameweek: 38 },
    { chip: "WC", chipSet: 2, startGameweek: 20, endGameweek: 38 }
].map(window => ({
    seasonId: 8,
    ...window
}));

function usage(playerId, chip, gameweek, seasonId = 8) {

    return {
        seasonId,
        playerId,
        chip,
        gameweek
    };

}

function summarize(
    currentGameweek,
    chips = [],
    gameweeks = [],
    configuration = availability
) {

    return buildSeasonChipSummary(
        {
            id: 8,
            currentGameweek
        },
        players,
        gameweeks,
        chips,
        configuration
    );

}

function slot(summary, playerId, chipSet, chip) {

    return summary.rows
        .find(row => row.playerId === playerId)
        .slots.find(item =>
            item.chipSet === chipSet &&
            item.chip === chip
        );

}


// ===================== TEST RUNNER ============================

let passed = 0;

function test(description, callback) {

    callback();

    passed++;

    console.log(`PASS: ${description}`);

}


// ===================== REGRESSION TESTS =======================

test("Both configured chip sets included", () => {

    const result = summarize(17);

    assert.equal(result.sets.length, 2);
    assert.equal(result.rows[0].slots.length, 8);

});

test("Chip set gameweek ranges correct", () => {

    const result = summarize(17);

    assert.equal(result.sets[0].startGameweek, 1);
    assert.equal(result.sets[0].endGameweek, 19);
    assert.equal(result.sets[1].startGameweek, 20);
    assert.equal(result.sets[1].endGameweek, 38);

});

test("First-set chip usage allocated correctly", () => {

    const result = summarize(17, [
        usage(1, "WC", 14)
    ]);

    assert.equal(slot(result, 1, 1, "WC").status, "used");
    assert.equal(slot(result, 1, 1, "WC").gameweeks[0], 14);

});

test("Second-set usage without first-set usage", () => {

    const result = summarize(25, [
        usage(1, "WC", 25)
    ]);

    assert.equal(slot(result, 1, 1, "WC").status, "ended");
    assert.equal(slot(result, 1, 2, "WC").status, "used");

});

test("GW19 and GW20 boundary allocated correctly", () => {

    const result = summarize(20, [
        usage(1, "BB", 19),
        usage(1, "BB", 20)
    ]);

    assert.equal(slot(result, 1, 1, "BB").gameweeks[0], 19);
    assert.equal(slot(result, 1, 2, "BB").gameweeks[0], 20);

});

test("Future chip set correctly identified", () => {

    const result = summarize(17);

    assert.equal(slot(result, 1, 2, "TC").status, "future");

});

test("Current window without recorded usage", () => {

    const result = summarize(17);

    assert.equal(
        slot(result, 1, 1, "WC").status,
        "not-recorded"
    );

});

test("Completed final gameweek ends chip window", () => {

    const result = summarize(19, [], [
        {
            seasonId: 8,
            gameweek: 19,
            finished: true
        }
    ]);

    assert.equal(slot(result, 1, 1, "WC").status, "ended");

});

test("Wildcard not available in GW1", () => {

    const result = summarize(1, [
        usage(1, "WC", 1)
    ]);

    assert.equal(slot(result, 1, 1, "WC").status, "future");
    assert.equal(result.unassignedUsages.length, 1);

});

test("Bench Boost available in GW1", () => {

    const result = summarize(1, [
        usage(1, "BB", 1)
    ]);

    assert.equal(slot(result, 1, 1, "BB").status, "used");

});

test("Multiple uses within one window detected", () => {

    const result = summarize(17, [
        usage(1, "WC", 14),
        usage(1, "WC", 8)
    ]);

    const wildcard = slot(result, 1, 1, "WC");

    assert.equal(wildcard.status, "multiple");
    assert.equal(wildcard.gameweeks.join(","), "8,14");

});

test("Usage without configured availability retained", () => {

    const result = summarize(
        17,
        [usage(1, "BB", 4)],
        [],
        []
    );

    assert.equal(result.sets.length, 0);
    assert.equal(result.unassignedUsages.length, 1);

});

test("Players outside active membership excluded", () => {

    const result = summarize(17, [
        usage(99, "BB", 4)
    ]);

    assert.equal(result.rows.length, 2);
    assert.equal(result.unassignedUsages.length, 0);

});

test("Other seasons excluded", () => {

    const result = summarize(17, [
        usage(1, "BB", 4, 7)
    ]);

    assert.equal(
        slot(result, 1, 1, "BB").status,
        "not-recorded"
    );

});

test("Different players allocated independently", () => {

    const result = summarize(17, [
        usage(1, "TC", 3),
        usage(2, "TC", 10)
    ]);

    assert.equal(slot(result, 1, 1, "TC").gameweeks[0], 3);
    assert.equal(slot(result, 2, 1, "TC").gameweeks[0], 10);

});

console.log();
console.log(`ALL ${passed} CHIP ALLOCATION TESTS PASSED`);