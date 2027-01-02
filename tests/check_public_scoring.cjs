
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
    "gameweekBiggestMoverDetails",
    "gameweekSelectedNumber",
    "gameweekPublicationStatus",
    "gameweekOverallNote"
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
    {
        gameweek: 1,
        finished: true,
        resultsStatus: "legacy",
        dataChecked: null
    },
    {
        gameweek: 2,
        finished: true,
        resultsStatus: "published",
        dataChecked: true
    }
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

// SECTION 11.6 PUBLICATION TESTS

// ===================== PUBLICATION ELIGIBILITY =====================

test("Finished legacy gameweek is eligible", () => {
    assert.equal(context.isGameweekPublished({
        finished: true,
        resultsStatus: "legacy",
        dataChecked: null
    }), true);
});

test("Unfinished legacy gameweek is ineligible", () => {
    assert.equal(context.isGameweekPublished({
        finished: false,
        resultsStatus: "legacy"
    }), false);
});

test("Confirmed published gameweek is eligible", () => {
    assert.equal(context.isGameweekPublished({
        finished: true,
        resultsStatus: "published",
        dataChecked: true
    }), true);
});

test("Published gameweek without data confirmation is ineligible", () => {
    for (const dataChecked of [false, null, undefined]) {
        assert.equal(context.isGameweekPublished({
            finished: true,
            resultsStatus: "published",
            dataChecked
        }), false);
    }
});

test("Unfinished published gameweek is ineligible", () => {
    assert.equal(context.isGameweekPublished({
        finished: false,
        resultsStatus: "published",
        dataChecked: true
    }), false);
});

test("Pending gameweek is ineligible even if finished", () => {
    assert.equal(context.isGameweekPublished({
        finished: true,
        resultsStatus: "pending",
        dataChecked: true
    }), false);
});

test("Missing or unknown publication status is ineligible", () => {
    for (const metadata of [
        null,
        undefined,
        { finished: true },
        { finished: true, resultsStatus: "unknown" }
    ]) {
        assert.equal(
            context.isGameweekPublished(metadata),
            false
        );
    }
});

// ===================== CAPTAIN PRESENTATION =====================

const originalSelection = {
    captainName: "Haaland",
    viceCaptainName: "Rogers"
};

function captainDisplay(selection, score, chip = null) {
    return plain(
        context.getGameweekCaptainDisplay(
            selection,
            score,
            chip
        )
    );
}

test("Early selections display without captain points", () => {
    assert.deepEqual(
        captainDisplay(originalSelection, null),
        {
            captain: "Haaland",
            viceCaptain: "Rogers"
        }
    );
});

test("Normal effective captain receives captain points", () => {
    assert.deepEqual(
        captainDisplay(originalSelection, {
            captainName: "Haaland",
            captainPoints: 12,
            captainMultiplier: 2
        }),
        {
            captain: "Haaland (12 pts)",
            viceCaptain: "Rogers"
        }
    );
});

test("Vice-captain substitution preserves original selection", () => {
    assert.deepEqual(
        captainDisplay(originalSelection, {
            captainName: "Rogers",
            captainPoints: 12,
            captainMultiplier: 2
        }),
        {
            captain: "Haaland",
            viceCaptain: "Rogers (12 pts) [C]"
        }
    );
});

test("Legacy captain information remains available", () => {
    assert.deepEqual(
        captainDisplay(null, {
            captainName: "Salah",
            captainPoints: 18,
            captainMultiplier: 2
        }),
        {
            captain: "Salah (18 pts)",
            viceCaptain: "\u2014"
        }
    );
});

test("Missing captain information remains unavailable", () => {
    assert.deepEqual(
        captainDisplay(null, null),
        {
            captain: "\u2014",
            viceCaptain: "\u2014"
        }
    );

    assert.deepEqual(
        captainDisplay(originalSelection, {
            captainName: null,
            captainPoints: null
        }),
        {
            captain: "Haaland",
            viceCaptain: "Rogers"
        }
    );
});

test("Zero and negative captain points remain visible", () => {
    for (const points of [0, -2]) {
        assert.equal(
            captainDisplay(originalSelection, {
                captainName: "Haaland",
                captainPoints: points,
                captainMultiplier: 2
            }).captain,
            `Haaland (${points} pts)`
        );
    }
});

test("Unmatched effective captain is explicitly identified", () => {
    assert.deepEqual(
        captainDisplay(originalSelection, {
            captainName: "Salah",
            captainPoints: 20,
            captainMultiplier: 2
        }),
        {
            captain: "Haaland [Effective: Salah (20 pts)]",
            viceCaptain: "Rogers"
        }
    );
});

test("Triple Captain annotation is retained without duplication", () => {
    const score = {
        captainName: "Haaland",
        captainPoints: 36,
        captainMultiplier: 3
    };

    assert.equal(
        captainDisplay(originalSelection, score).captain,
        "Haaland (36 pts) \u00b7 TC"
    );

    assert.equal(
        captainDisplay(originalSelection, score, "TC").captain,
        "Haaland (36 pts)"
    );
});

// ===================== PUBLICATION TEST FIXTURES =====================

const pendingScore = context.mapSeasonScores([
    rawScore(1, 3, 999, 0, 0, "Haaland", 300, 2)
])[0];

context.publicationFixture = {
    players,
    gameweeks: [
        ...gameweeks,
        {
            gameweek: 3,
            finished: false,
            resultsStatus: "pending",
            dataChecked: null,
            selectionsLastImportedAt: "2027-01-02T08:00:00Z"
        },
        {
            gameweek: 4,
            finished: true,
            resultsStatus: "pending",
            dataChecked: true
        }
    ],
    scores: [
        ...scores,
        pendingScore
    ],
    selections: [
        {
            playerId: 1,
            gameweek: 2,
            captainName: "Salah",
            viceCaptainName: "Haaland"
        },
        {
            playerId: 1,
            gameweek: 3,
            captainName: "Haaland",
            viceCaptainName: "Rogers"
        }
    ],
    chips: [
        ...context.fixture.chips,
        { playerId: 1, gameweek: 3, chip: "FH" }
    ]
};

vm.runInContext(`
    Object.assign(gameweekPageData, publicationFixture);
`, context);

// ===================== PENDING GAMEWEEK PROTECTION =====================

test("Published score filtering excludes pending and unknown gameweeks", () => {
    const result = context.getPublishedScores(
        context.publicationFixture.gameweeks,
        [
            ...context.publicationFixture.scores,
            { ...pendingScore, gameweek: 4 },
            { ...pendingScore, gameweek: 99 }
        ]
    );

    assert.equal(result.length, scores.length);

    assert.ok(result.every(score => score.gameweek <= 2));
});

test("Latest published gameweek excludes pending gameweeks", () => {
    assert.equal(
        context.getLatestPublishedGameweek(
            context.publicationFixture.gameweeks
        ),
        2
    );

    assert.equal(
        context.getLatestPublishedGameweek([]),
        0
    );
});

test("Pending score cannot affect cumulative standings", () => {
    assert.deepEqual(
        plain(context.getOverallStandingsAtGameweek(3)),
        plain(context.getOverallStandingsAtGameweek(2))
    );
});

test("Pending gameweek table displays selections but no score", () => {
    context.renderGameweekResults(3, [pendingScore]);

    const rows = tableRows("#gameweekResultsTable tbody");
    const alpha = rows.find(row => row[1] === "Alpha");

    assert.equal(rows.length, players.length);
    assert.equal(alpha[0], "\u2014");
    assert.equal(alpha[2], "\u2014");
    assert.equal(alpha[3], "\u2014");
    assert.equal(alpha[4], "\u2014");

    assert.equal(alpha.at(-4), "\u2014");
    assert.equal(alpha.at(-3), "Haaland");
    assert.equal(alpha.at(-2), "Rogers");
    assert.equal(alpha.at(-1), "FH");

    assert.ok(!alpha.join(" ").includes("999"));
});

test("Pending gameweek highlights await final results", () => {
    context.renderGameweekSummary(3);

    for (const id of [
        "gameweekTopScorer",
        "gameweekBestCaptain",
        "gameweekBiggestMover"
    ]) {
        assert.equal(
            elements[id].textContent,
            "\u2014"
        );
    }

    for (const id of [
        "gameweekTopScorerDetails",
        "gameweekBestCaptainDetails",
        "gameweekBiggestMoverDetails"
    ]) {
        assert.equal(
            elements[id].textContent,
            "Awaiting final results"
        );
    }
});

test("Pending gameweek status distinguishes imported selections", () => {
    context.renderGameweekSummary(3);

    assert.equal(
        elements.gameweekPublicationStatus.textContent,
        "Selections imported - final results pending"
    );

    context.renderGameweekSummary(4);

    assert.equal(
        elements.gameweekPublicationStatus.textContent,
        "Awaiting selections and final results"
    );
});

// ===================== PUBLISHED AND LEGACY RENDERING =====================

test("Published results display effective vice-captain points", () => {
    context.renderGameweekSummary(2);

    const alpha = tableRows("#gameweekResultsTable tbody")
        .find(row => row[1] === "Alpha");

    assert.equal(alpha.at(-3), "Salah");
    assert.equal(alpha.at(-2), "Haaland (24 pts) [C]");
});

test("Published gameweek status and highlights are restored", () => {
    assert.equal(
        elements.gameweekPublicationStatus.textContent,
        "Final results published"
    );

    assert.equal(
        elements.gameweekTopScorer.textContent,
        "Tied: Bravo / Charlie"
    );

    assert.equal(
        elements.gameweekTopScorerDetails.textContent,
        "75 points"
    );
});

test("Legacy results retain captain without inventing vice-captain", () => {
    context.renderGameweekSummary(1);

    const alpha = tableRows("#gameweekResultsTable tbody")
        .find(row => row[1] === "Alpha");

    assert.equal(alpha.at(-3), "Haaland (24 pts)");
    assert.equal(alpha.at(-2), "\u2014");

    assert.equal(
        elements.gameweekPublicationStatus.textContent,
        "Historical results"
    );
});

test("Vice-Captain column preserves table alignment", () => {
    context.renderGameweekSummary(1);

    assert.ok(
        tableRows("#gameweekResultsTable tbody")
            .every(row => row.length === 10)
    );

    context.renderGameweekSummary(2);

    assert.ok(
        tableRows("#gameweekResultsTable tbody")
            .every(row => row.length === 12)
    );
});

console.log();


// ===================== PUBLICATION PRESENTATION =====================

test("Pending publication uses pending status styling", () => {

    context.renderGameweekSummary(3);

    assert.equal(
        elements.gameweekPublicationStatus.className,
        "gameweek-status-pending"
    );

});

test("Pending gameweek explains latest published standings", () => {

    context.renderGameweekSummary(3);

    assert.equal(
        elements.gameweekOverallNote.textContent,
        "Overall standings include published results through GW2."
    );

    assert.equal(
        elements.gameweekOverallNote.hidden,
        false
    );

    assert.equal(
        elements.gameweekPublicationStatus.title,
        elements.gameweekOverallNote.textContent
    );

});

test("Pending gameweek without selections retains standings explanation", () => {

    context.renderGameweekSummary(4);

    assert.equal(
        elements.gameweekPublicationStatus.textContent,
        "Awaiting selections and final results"
    );

    assert.equal(
        elements.gameweekPublicationStatus.className,
        "gameweek-status-pending"
    );

    assert.equal(
        elements.gameweekOverallNote.textContent,
        "Overall standings include published results through GW2."
    );

    assert.equal(
        elements.gameweekOverallNote.hidden,
        false
    );

});

test("Published gameweek uses published status styling", () => {

    context.renderGameweekSummary(2);

    assert.equal(
        elements.gameweekPublicationStatus.className,
        "gameweek-status-published"
    );

});

test("Historical gameweek uses legacy status styling", () => {

    context.renderGameweekSummary(1);

    assert.equal(
        elements.gameweekPublicationStatus.className,
        "gameweek-status-legacy"
    );

});

test("Published and historical navigation clears pending explanation", () => {

    for (const gameweek of [2, 1]) {

        context.renderGameweekSummary(3);

        assert.equal(
            elements.gameweekOverallNote.hidden,
            false
        );

        context.renderGameweekSummary(gameweek);

        assert.equal(
            elements.gameweekOverallNote.hidden,
            true
        );

        assert.equal(
            elements.gameweekOverallNote.textContent,
            ""
        );

        assert.equal(
            elements.gameweekPublicationStatus.title,
            ""
        );

    }

});

console.log();

console.log(`ALL ${passed} PUBLIC SCORING TESTS PASSED`);