const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");

const context = vm.createContext({
    console: {
        log() {},
        clear() {},
        error() {}
    },
    document: {
        addEventListener() {}
    },
    window: {
        addEventListener() {}
    },
    appData: {
        gameweeks: []
    }
});

for (const file of ["utils.js", "app.js"]) {

    let source = fs.readFileSync(
        path.join(root, "js", file),
        "utf8"
    );

    if (file === "app.js") {

        const startupPattern = /\bstartup\(\);\s*$/;

        assert.ok(
            startupPattern.test(source),
            "Application startup call not found"
        );

        source = source.replace(startupPattern, "");
    }

    vm.runInContext(
        source,
        context,
        { filename: file }
    );
}

const getOverallLeague = vm.runInContext(
    "getOverallLeague",
    context
);

const calculatePeriodCompetition = vm.runInContext(
    "calculatePeriodCompetition",
    context
);

const players = [
    { id: 1, name: "Player A" },
    { id: 2, name: "Player B" }
];

function makeSeason(currentGameweek) {
    return {
        id: 8,
        totalGameweeks: 38,
        currentGameweek
    };
}

function makeGameweeks(
    publishedThrough,
    legacyThrough = 0
) {
    return Array.from({ length: 38 }, (_, index) => {
        const gameweek = index + 1;
        const published = gameweek <= publishedThrough;
        const legacy = gameweek <= legacyThrough;

        return {
            gameweek,
            finished: published,
            resultsStatus: legacy
                ? "legacy"
                : published
                    ? "published"
                    : "pending",
            dataChecked: legacy
                ? null
                : published
                    ? true
                    : null
        };
    });
}

function makeScore(
    playerId,
    gameweek,
    grossPoints = 50,
    transferCost = 0,
    adjustment = 0
) {
    return {
        playerId,
        gameweek,
        grossPoints,
        transferCost,
        netPoints: grossPoints - transferCost,
        adjustment,
        leaguePoints:
            grossPoints - transferCost + adjustment
    };
}

function getPeriod(result, number) {
    const period = result.periods.find(
        item => item.period === number
    );

    assert.ok(period, `Period ${number} missing`);

    return period;
}

function getPlayer(period, playerId) {
    const player = period.players.find(
        item => item.playerId === playerId
    );

    assert.ok(player, `Player ${playerId} missing`);

    return player;
}

function getWins(result, playerId) {
    return result.runningTotals.find(
        player => player.playerId === playerId
    ).wins;
}

let passed = 0;

function check(name, callback) {
    callback();
    passed++;
    console.log(`PASS: ${name}`);
}

// ===================== OVERALL LEAGUE =====================

check("Pending scores cannot affect overall league", () => {
    const league = getOverallLeague(
        players,
        [
            makeScore(1, 18, 80),
            makeScore(2, 18, 60),
            makeScore(2, 19, 999)
        ],
        makeGameweeks(18, 17)
    );

    assert.equal(league[0].id, 1);
    assert.equal(league[0].total, 80);
    assert.equal(league[1].total, 60);
});

check("Published league retains deductions and adjustments", () => {
    const league = getOverallLeague(
        players,
        [makeScore(1, 18, 80, 4, 3)],
        makeGameweeks(18, 17)
    );

    assert.equal(league[0].grossPoints, 80);
    assert.equal(league[0].transferCost, 4);
    assert.equal(league[0].netPoints, 76);
    assert.equal(league[0].adjustment, 3);
    assert.equal(league[0].total, 79);
});

check("Legacy and published scores combine correctly", () => {
    const league = getOverallLeague(
        players,
        [
            makeScore(1, 17, 50),
            makeScore(1, 18, 60)
        ],
        makeGameweeks(18, 17)
    );

    assert.equal(league[0].total, 110);
});

check("Unknown gameweeks cannot affect overall league", () => {
    const league = getOverallLeague(
        players,
        [makeScore(1, 99, 999)],
        makeGameweeks(18, 17)
    );

    assert.equal(league[0].total, 0);
    assert.equal(league[1].total, 0);
});

// ===================== PERIOD STATUS =====================

check("GW19 early selections preserve period statuses", () => {
    const result = calculatePeriodCompetition(
        makeSeason(19),
        players,
        [],
        makeGameweeks(18, 17)
    );

    assert.equal(result.periods.length, 10);

    for (let number = 1; number <= 4; number++) {
        assert.equal(
            getPeriod(result, number).status,
            "completed"
        );
    }

    assert.equal(getPeriod(result, 5).status, "current");

    for (let number = 6; number <= 10; number++) {
        assert.equal(
            getPeriod(result, number).status,
            "future"
        );
    }
});

check("Pending scores cannot affect period totals", () => {
    const result = calculatePeriodCompetition(
        makeSeason(19),
        players,
        [
            makeScore(1, 17, 50),
            makeScore(1, 18, 60),
            makeScore(1, 19, 999)
        ],
        makeGameweeks(18, 17)
    );

    assert.equal(
        getPlayer(getPeriod(result, 5), 1).points,
        110
    );
});

check("GW20 pending results prevent period win", () => {
    const result = calculatePeriodCompetition(
        makeSeason(20),
        players,
        [
            makeScore(1, 19, 80),
            makeScore(2, 19, 60)
        ],
        makeGameweeks(19, 17)
    );

    const period = getPeriod(result, 5);

    assert.equal(period.status, "current");
    assert.equal(getPlayer(period, 1).won, false);
    assert.equal(getWins(result, 1), 0);
});

check("GW21 early selections cannot complete Period 5", () => {
    const result = calculatePeriodCompetition(
        makeSeason(21),
        players,
        [
            makeScore(1, 19, 80),
            makeScore(1, 20, 999)
        ],
        makeGameweeks(19, 17)
    );

    assert.equal(getPeriod(result, 5).status, "current");
    assert.equal(getPeriod(result, 6).status, "current");
    assert.equal(getPlayer(getPeriod(result, 5), 1).points, 80);
    assert.equal(getWins(result, 1), 0);

    const earliestIncomplete = result.periods.find(
        period => period.status === "current"
    );

    assert.equal(earliestIncomplete.period, 5);
});

check("Publishing GW20 immediately completes Period 5", () => {
    const result = calculatePeriodCompetition(
        makeSeason(20),
        players,
        [
            makeScore(1, 19, 80),
            makeScore(1, 20, 70),
            makeScore(2, 20, 60)
        ],
        makeGameweeks(20, 17)
    );

    const period = getPeriod(result, 5);

    assert.equal(period.status, "completed");
    assert.equal(getPlayer(period, 1).points, 150);
    assert.equal(getPlayer(period, 1).won, true);
    assert.equal(getWins(result, 1), 1);
    assert.equal(getWins(result, 2), 0);
});

check("Missing gameweek prevents period completion", () => {
    const gameweeks = makeGameweeks(20, 17).filter(
        gameweek => gameweek.gameweek !== 18
    );

    const result = calculatePeriodCompetition(
        makeSeason(21),
        players,
        [makeScore(1, 20, 80)],
        gameweeks
    );

    assert.equal(getPeriod(result, 5).status, "current");
    assert.equal(getWins(result, 1), 0);
});

check("Finished pending gameweek prevents period completion", () => {
    const gameweeks = makeGameweeks(20, 17);

    gameweeks[19].resultsStatus = "pending";

    const result = calculatePeriodCompetition(
        makeSeason(21),
        players,
        [makeScore(1, 19, 80)],
        gameweeks
    );

    assert.equal(getPeriod(result, 5).status, "current");
    assert.equal(getWins(result, 1), 0);
});

check("Unconfirmed publication prevents period completion", () => {
    const gameweeks = makeGameweeks(20, 17);

    gameweeks[19].dataChecked = false;

    const result = calculatePeriodCompetition(
        makeSeason(21),
        players,
        [makeScore(1, 19, 80)],
        gameweeks
    );

    assert.equal(getPeriod(result, 5).status, "current");
    assert.equal(getWins(result, 1), 0);
});

check("Tied period winners share one period win", () => {
    const result = calculatePeriodCompetition(
        makeSeason(20),
        players,
        [
            makeScore(1, 20, 80),
            makeScore(2, 20, 80)
        ],
        makeGameweeks(20, 17)
    );

    const period = getPeriod(result, 5);

    assert.equal(getPlayer(period, 1).won, true);
    assert.equal(getPlayer(period, 2).won, true);
    assert.equal(getWins(result, 1), 0.5);
    assert.equal(getWins(result, 2), 0.5);
});

check("Period scoring retains deductions and adjustments", () => {
    const result = calculatePeriodCompetition(
        makeSeason(20),
        players,
        [
            makeScore(1, 20, 80, 8, 2),
            makeScore(2, 20, 75)
        ],
        makeGameweeks(20, 17)
    );

    const period = getPeriod(result, 5);

    assert.equal(getPlayer(period, 1).points, 74);
    assert.equal(getPlayer(period, 2).points, 75);
    assert.equal(getPlayer(period, 2).won, true);
});

check("Completed period without scores awards no win", () => {
    const result = calculatePeriodCompetition(
        makeSeason(20),
        players,
        [],
        makeGameweeks(20, 17)
    );

    assert.equal(getPeriod(result, 5).status, "completed");
    assert.equal(getWins(result, 1), 0);
    assert.equal(getWins(result, 2), 0);
});

// ===================== SEASON COMPLETION =====================

check("GW38 pending results keep final period open", () => {
    const result = calculatePeriodCompetition(
        makeSeason(38),
        players,
        [makeScore(1, 37, 80)],
        makeGameweeks(37, 17)
    );

    const period = getPeriod(result, 10);

    assert.equal(period.startGameweek, 37);
    assert.equal(period.endGameweek, 38);
    assert.equal(period.status, "current");
    assert.equal(getWins(result, 1), 0);
});

check("GW38 publication completes final period without GW39", () => {
    const result = calculatePeriodCompetition(
        makeSeason(38),
        players,
        [
            makeScore(1, 37, 80),
            makeScore(1, 38, 70),
            makeScore(2, 38, 60)
        ],
        makeGameweeks(38, 17)
    );

    assert.equal(getPeriod(result, 10).status, "completed");
    assert.equal(getWins(result, 1), 1);

    assert.ok(
        result.periods.every(
            period => period.status === "completed"
        )
    );
});

check("New season without published results awards no wins", () => {
    const result = calculatePeriodCompetition(
        makeSeason(1),
        players,
        [],
        makeGameweeks(0)
    );

    assert.equal(getPeriod(result, 1).status, "current");
    assert.equal(getPeriod(result, 2).status, "future");
    assert.equal(getWins(result, 1), 0);
    assert.equal(getWins(result, 2), 0);
});

assert.equal(passed, 18);

console.log(
    `\nALL ${passed} PERIOD PUBLICATION TESTS PASSED`
);