
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");


// ===================== TEST DOM ==============================

function makeElement() {

    const classes = new Set();

    return {
        children: [],
        hidden: false,
        title: "",
        text: "",

        classList: {
            add: name => classes.add(name),
            contains: name => classes.has(name)
        },

        appendChild(child) {
            this.children.push(child);
            return child;
        },

        insertCell() {
            return this.appendChild(makeElement());
        },

        setAttribute() {},

        set textContent(value) {
            this.children = [];
            this.text = String(value);
        },

        get textContent() {
            return this.text + this.children
                .map(child => child.textContent)
                .join("");
        },

        set innerHTML(value) {
            assert.equal(value, "");
            this.textContent = "";
        }
    };

}

const elementIds = [
    "#overallTable tbody",
    "overallAdjustmentHeading",
    "overallLeagueHeading",
    "#gameweekResultsTable tbody",
    "gameweekAdjustmentHeading",
    "gameweekLeagueHeading",
    "gameweekTopScorer",
    "gameweekTopScorerDetails",
    "gameweekBestCaptain",
    "gameweekBestCaptainDetails",
    "gameweekBiggestMover",
    "gameweekBiggestMoverDetails"
];

const elements = Object.fromEntries(
    elementIds.map(id => [id, makeElement()])
);

function getElement(id) {

    assert.ok(elements[id], `Unexpected DOM element: ${id}`);

    return elements[id];

}

const context = vm.createContext({

    console: {
        log() {},
        clear() {},
        error() {}
    },

    document: {
        getElementById: getElement,
        querySelector: getElement,
        createElement: makeElement
    }

});


// ===================== LOAD PRODUCTION CODE ==================

function loadScript(filename, startupPattern = null) {

    const scriptPath = path.join(
        __dirname,
        "..",
        "js",
        filename
    );

    let source = fs.readFileSync(scriptPath, "utf8");

    if (startupPattern) {

        assert.ok(
            startupPattern.test(source),
            `Startup call not found in ${filename}`
        );

        source = source.replace(startupPattern, "");

    }

    vm.runInContext(source, context, {
        filename: scriptPath
    });

}

loadScript("utils.js");
loadScript("data.js");
loadScript("app.js", /\bstartup\(\);\s*$/);
loadScript("gameweeks.js", /\bstartupGameweeks\(\);\s*$/);


// ===================== TEST FIXTURES ==========================

const players = [
    { id: 1, name: "Alpha" },
    { id: 2, name: "Bravo" },
    { id: 3, name: "Charlie" },
    { id: 4, name: "Delta" },
    { id: 5, name: "Echo" },
    { id: 6, name: "Foxtrot" }
];

function rawScore(
    playerId,
    gameweek,
    gross,
    cost = 0,
    adjustment = 0,
    captain = null,
    captainPoints = null,
    multiplier = null
) {

    return {
        player_id: playerId,
        gameweek,
        gross_points: gross,
        transfer_cost: cost,
        net_points: gross - cost,
        adjustment,
        league_points: gross - cost + adjustment,
        captain_name: captain,
        captain_points: captainPoints,
        captain_multiplier: multiplier,
        imported_at: null,
        modified_at: null,
        note: null
    };

}

const rawScores = [

    rawScore(1, 1, 50, 0, 0, "Haaland", 24, 2),
    rawScore(2, 1, 60, 4, 0, "Salah", 23, 2),
    rawScore(3, 1, 54, 0, 0, "Other", 20, 2),
    rawScore(4, 1, 0),
    rawScore(5, 1, 1, 4),

    rawScore(1, 2, 80, 8, 0, "Haaland", 24, 2),
    rawScore(2, 2, 75, 0, 0, "Salah", 24, 2),
    rawScore(3, 2, 73, 0, 2, "Haaland", 24, 2),
    rawScore(4, 2, 0, 0, 0, "Other", 36, 3),
    rawScore(5, 2, 2, 4)

];

const scores = context.mapSeasonScores(rawScores);

const gameweeks = [
    { gameweek: 1, finished: true },
    { gameweek: 2, finished: true }
];

context.fixture = {
    players,
    scores,
    gameweeks,
    chips: [
        { playerId: 1, gameweek: 2, chip: "BB" },
        { playerId: 4, gameweek: 2, chip: "TC" }
    ]
};

vm.runInContext(`
    Object.assign(appData, fixture);
    Object.assign(gameweekPageData, fixture);
`, context);

const weekTwoScores = scores.filter(
    score => score.gameweek === 2
);

function tableRows(id) {

    return elements[id].children.map(row =>
        row.children.map(cell => cell.textContent)
    );

}

function plain(value) {

    return JSON.parse(JSON.stringify(value));

}


// ===================== TEST RUNNER ===========================

let passed = 0;

function test(description, callback) {

    callback();

    passed++;

    console.log(`PASS: ${description}`);

}


// ===================== SCORING TESTS =========================

test("Authoritative score mapping", () => {

    const score = weekTwoScores[0];

    assert.equal(score.grossPoints, 80);
    assert.equal(score.transferCost, 8);
    assert.equal(score.netPoints, 72);
    assert.equal(score.leaguePoints, 72);

    assert.ok(!("points" in score));
    assert.ok(!("fplPoints" in score));

});

test("Missing scoring field rejected", () => {

    const invalid = { ...rawScores[0] };

    delete invalid.net_points;

    assert.throws(
        () => context.mapSeasonScores([invalid]),
        /Invalid scoring field/
    );

});

test("Season totals and deductions calculated correctly", () => {

    const league = context.getOverallLeague(players, scores);

    const alpha = league.find(player => player.id === 1);

    assert.equal(alpha.grossPoints, 130);
    assert.equal(alpha.transferCost, 8);
    assert.equal(alpha.netPoints, 122);
    assert.equal(alpha.total, 122);

});

test("Overall ranking includes manual adjustments", () => {

    const league = context.getOverallLeague(players, scores);

    assert.equal(league[0].name, "Bravo");
    assert.equal(league[0].total, 131);

    assert.equal(league[1].name, "Charlie");
    assert.equal(league[1].netPoints, 127);
    assert.equal(league[1].adjustment, 2);
    assert.equal(league[1].total, 129);

});

test("Overall table displays adjustment columns", () => {

    context.renderOverallLeague();

    assert.equal(
        elements.overallAdjustmentHeading.hidden,
        false
    );

    const rows = tableRows("#overallTable tbody");

    assert.deepEqual(rows[1], [
        "2", "Charlie", "127", "0", "127", "+2", "129"
    ]);

    assert.ok(
        elements["#overallTable tbody"].children[0]
            .classList.contains("overall-season-winner")
    );

});

test("Overall table hides unused adjustment columns", () => {

    vm.runInContext(
        "appData.scores = fixture.scores.filter(s => s.gameweek === 1)",
        context
    );

    context.renderOverallLeague();

    assert.equal(
        elements.overallAdjustmentHeading.hidden,
        true
    );

    assert.equal(
        tableRows("#overallTable tbody")[0].length,
        5
    );

    vm.runInContext(
        "appData.scores = fixture.scores",
        context
    );

});

test("Cumulative standings use authoritative league points", () => {

    const standings = context.getOverallStandingsAtGameweek(2);

    assert.equal(standings[0].playerName, "Bravo");
    assert.equal(standings[0].totalPoints, 131);

});

test("Gameweek ranking deducts costs and preserves ties", () => {

    context.renderGameweekResults(2, weekTwoScores);

    const rows = tableRows("#gameweekResultsTable tbody");

    assert.deepEqual(
        rows.slice(0, 3).map(row => row.slice(0, 2)),
        [
            ["1", "Bravo"],
            ["1", "Charlie"],
            ["3", "Alpha"]
        ]
    );

});

test("Gameweek score breakdown and chip usage", () => {

    const rows = tableRows("#gameweekResultsTable tbody");

    const alpha = rows.find(row => row[1] === "Alpha");

    assert.deepEqual(alpha.slice(2, 7), [
        "80", "-8", "72", "0", "72"
    ]);

    assert.equal(alpha.at(-1), "BB");

});

test("Zero, negative and missing scores distinguished", () => {

    const rows = tableRows("#gameweekResultsTable tbody");

    assert.equal(rows[3][0], "4");
    assert.equal(rows[3][4], "0");

    assert.equal(rows[4][0], "5");
    assert.equal(rows[4][4], "-2");

    assert.equal(rows[5][0], "—");
    assert.equal(rows[5][4], "—");

});

test("Top Scorer uses corrected scoring and retains ties", () => {

    context.renderGameweekTopScorer(weekTwoScores);

    assert.equal(
        elements.gameweekTopScorer.textContent,
        "Tied: Bravo / Charlie"
    );

    assert.equal(
        elements.gameweekTopScorerDetails.textContent,
        "75 points"
    );

});


// ===================== CAPTAIN GROUPING ======================

test("Different tied gameweek captains grouped separately", () => {

    const result = context.getGameweekCaptainLeaders(
        players,
        weekTwoScores
    );

    assert.equal(result.highestPoints, 24);
    assert.equal(result.groups.length, 2);

    assert.equal(result.groups[0].captainName, "Haaland");

    assert.deepEqual(
        plain(result.groups[0].playerNames),
        ["Alpha", "Charlie"]
    );

    assert.equal(result.groups[1].captainName, "Salah");

    assert.deepEqual(
        plain(result.groups[1].playerNames),
        ["Bravo"]
    );

});

test("Triple Captain excluded from grouped results", () => {

    const result = context.getGameweekCaptainLeaders(
        players,
        weekTwoScores
    );

    assert.ok(
        result.groups.every(
            group => group.captainName !== "Other"
        )
    );

});

test("Season captain groups separate different gameweeks", () => {

    const result = context.calculateMysteryCaptainPrize(
        players,
        gameweeks,
        scores
    );

    const groups = context.groupSeasonCaptainLeaders(
        players,
        result.winningScores
    );

    assert.equal(result.highestPoints, 24);
    assert.equal(groups.length, 3);

    assert.equal(groups[0].gameweek, 1);
    assert.equal(groups[0].captainName, "Haaland");

    assert.equal(groups[1].gameweek, 2);
    assert.equal(groups[1].captainName, "Haaland");

    assert.equal(groups[2].gameweek, 2);
    assert.equal(groups[2].captainName, "Salah");

    assert.equal(
        groups.reduce(
            (total, group) => total + group.playerNames.length,
            0
        ),
        result.winningScores.length
    );

});

test("No eligible captain data handled correctly", () => {

    const result = context.getGameweekCaptainLeaders(
        players,
        []
    );

    assert.equal(result.highestPoints, null);
    assert.equal(result.groups.length, 0);

});

console.log();
console.log(`ALL ${passed} PUBLIC SCORING TESTS PASSED`);