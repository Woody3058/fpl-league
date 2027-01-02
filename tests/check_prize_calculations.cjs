
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");


// ===================== LOAD SHARED FUNCTIONS =================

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

const {
    getRankedPosition,
    getPrizeEligibleScores,
    calculateHighestGameweekPrize,
    calculateMysteryCaptainPrize
} = context;


// ===================== TEST DATA =============================

const players = [
    { id: 1, name: "Carl" },
    { id: 2, name: "Ryan" },
    { id: 3, name: "Paul" }
];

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
    },
    {
        gameweek: 3,
        finished: false,
        resultsStatus: "pending",
        dataChecked: null
    },
    {
        gameweek: 4,
        finished: true,
        resultsStatus: "published",
        dataChecked: true
    }
];

function makeScore(playerId, gameweek, options = {}) {

    return {
        playerId,
        gameweek,
        grossPoints: 100,
        transferCost: 0,
        netPoints: 100,
        adjustment: 0,
        leaguePoints: 100,
        captainName: "Test Captain",
        captainPoints: 20,
        captainMultiplier: 2,
        ...options
    };

}


// ===================== TEST RUNNER ===========================

let passed = 0;

function check(description, callback) {

    callback();

    passed++;

    console.log(`PASS: ${description}`);

}


// ===================== RANKING TESTS =========================

check("Standard competition ranking", () => {

    assert.equal(
        getRankedPosition(100, 0, null, 0),
        1
    );

    assert.equal(
        getRankedPosition(90, 1, 100, 1),
        2
    );

});

check("Tied competition ranking", () => {

    assert.equal(
        getRankedPosition(90, 2, 90, 2),
        2
    );

    assert.equal(
        getRankedPosition(80, 3, 90, 2),
        4
    );

});


// ===================== ELIGIBILITY TESTS =====================

check("Inactive players excluded", () => {

    const scores = [
        makeScore(1, 1),
        makeScore(99, 1)
    ];

    const result = getPrizeEligibleScores(
        players, gameweeks, scores
    );

    assert.equal(result.length, 1);
    assert.equal(result[0].playerId, 1);

});

check("Unfinished gameweeks excluded", () => {

    const scores = [
        makeScore(1, 1),
        makeScore(2, 3)
    ];

    const result = getPrizeEligibleScores(
        players, gameweeks, scores
    );

    assert.equal(result.length, 1);
    assert.equal(result[0].gameweek, 1);

});

check("Unknown gameweeks excluded", () => {

    const result = getPrizeEligibleScores(
        players,
        gameweeks,
        [makeScore(1, 99)]
    );

    assert.equal(result.length, 0);

});


// ===================== HIGHEST GAMEWEEK TESTS ================

check("Highest league points wins, not gross points", () => {

    const scores = [
        makeScore(1, 1, {
            grossPoints: 100,
            transferCost: 8,
            netPoints: 92,
            leaguePoints: 92
        }),
        makeScore(2, 1, {
            grossPoints: 96,
            netPoints: 96,
            leaguePoints: 96
        })
    ];

    const result = calculateHighestGameweekPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 96);
    assert.equal(result.winners[0].playerId, 2);

});

check("Positive manual adjustment included", () => {

    const scores = [
        makeScore(1, 1, {
            adjustment: 5,
            leaguePoints: 105
        }),
        makeScore(2, 1)
    ];

    const result = calculateHighestGameweekPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 105);
    assert.equal(result.winners[0].playerId, 1);

});

check("Negative manual adjustment included", () => {

    const scores = [
        makeScore(1, 1, {
            adjustment: -5,
            leaguePoints: 95
        }),
        makeScore(2, 1)
    ];

    const result = calculateHighestGameweekPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 100);
    assert.equal(result.winners[0].playerId, 2);

});

check("Single winner receives full prize share", () => {

    const result = calculateHighestGameweekPrize(
        players,
        gameweeks,
        [makeScore(1, 1)]
    );

    assert.equal(result.winners.length, 1);
    assert.equal(result.winners[0].prizeShare, 1);

});

check("Repeated winning performances receive one share", () => {

    const scores = [
        makeScore(1, 1),
        makeScore(1, 2),
        makeScore(2, 4)
    ];

    const result = calculateHighestGameweekPrize(
        players, gameweeks, scores
    );

    assert.equal(result.winningScores.length, 3);
    assert.equal(result.winners.length, 2);

    assert.equal(result.winners[0].playerName, "Carl");
    assert.equal(result.winners[0].prizeShare, 0.5);
    assert.equal(result.winners[0].gameweeks.join(","), "1,2");

    assert.equal(result.winners[1].playerName, "Ryan");
    assert.equal(result.winners[1].prizeShare, 0.5);

});

check("Three tied players receive equal shares", () => {

    const scores = [
        makeScore(1, 1),
        makeScore(2, 1),
        makeScore(3, 1)
    ];

    const result = calculateHighestGameweekPrize(
        players, gameweeks, scores
    );

    assert.equal(result.winners.length, 3);

    for (const winner of result.winners) {
        assert.equal(winner.prizeShare, 1 / 3);
    }

});

check("All four chip types remain eligible", () => {

    for (const chip of ["WC", "FH", "BB", "TC"]) {

        const result = calculateHighestGameweekPrize(
            players,
            gameweeks,
            [makeScore(1, 1, {
                chip,
                captainMultiplier: chip === "TC" ? 3 : 2
            })]
        );

        assert.equal(result.winners.length, 1);

    }

});

check("Ineligible high scores cannot win", () => {

    const scores = [
        makeScore(1, 1),
        makeScore(99, 1, {
            grossPoints: 200,
            netPoints: 200,
            leaguePoints: 200
        }),
        makeScore(2, 3, {
            grossPoints: 300,
            netPoints: 300,
            leaguePoints: 300
        })
    ];

    const result = calculateHighestGameweekPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 100);
    assert.equal(result.winners[0].playerId, 1);

});

check("No positive gameweek scores", () => {

    const scores = [
        makeScore(1, 1, {
            grossPoints: 0,
            netPoints: 0,
            leaguePoints: 0
        }),
        makeScore(2, 1, {
            grossPoints: 2,
            transferCost: 4,
            netPoints: -2,
            leaguePoints: -2
        })
    ];

    const result = calculateHighestGameweekPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, null);
    assert.equal(result.winners.length, 0);

});

check("No gameweek score records", () => {

    const result = calculateHighestGameweekPrize(
        players, gameweeks, []
    );

    assert.equal(result.highestPoints, null);
    assert.equal(result.winners.length, 0);

});


// ===================== MYSTERY CAPTAIN TESTS =================

check("Highest eligible captain score wins", () => {

    const scores = [
        makeScore(1, 1, { captainPoints: 20 }),
        makeScore(2, 1, { captainPoints: 24 })
    ];

    const result = calculateMysteryCaptainPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 24);
    assert.equal(result.winningScores[0].playerId, 2);

});

check("Triple Captain excluded", () => {

    const scores = [
        makeScore(1, 1, {
            captainPoints: 36,
            captainMultiplier: 3
        }),
        makeScore(2, 1, {
            captainPoints: 24
        })
    ];

    const result = calculateMysteryCaptainPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 24);
    assert.equal(result.winningScores[0].playerId, 2);

});

check("Inactive captain prize candidates excluded", () => {

    const scores = [
        makeScore(1, 1),
        makeScore(99, 1, { captainPoints: 40 })
    ];

    const result = calculateMysteryCaptainPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 20);

});

check("Unfinished gameweek captains excluded", () => {

    const scores = [
        makeScore(1, 1),
        makeScore(2, 3, { captainPoints: 40 })
    ];

    const result = calculateMysteryCaptainPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 20);

});

check("Missing captain information excluded", () => {

    const scores = [
        makeScore(1, 1, { captainPoints: null }),
        makeScore(2, 1, { captainMultiplier: null })
    ];

    const result = calculateMysteryCaptainPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, null);
    assert.equal(result.winningScores.length, 0);

});

check("Non-positive captain scores excluded", () => {

    const scores = [
        makeScore(1, 1, { captainPoints: 0 }),
        makeScore(2, 1, { captainPoints: -2 })
    ];

    const result = calculateMysteryCaptainPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, null);

});

check("Tied captain performances retained", () => {

    const scores = [
        makeScore(1, 1),
        makeScore(1, 2),
        makeScore(2, 4)
    ];

    const result = calculateMysteryCaptainPrize(
        players, gameweeks, scores
    );

    assert.equal(result.highestPoints, 20);
    assert.equal(result.winningScores.length, 3);

});

check("No captain score records", () => {

    const result = calculateMysteryCaptainPrize(
        players, gameweeks, []
    );

    assert.equal(result.highestPoints, null);
    assert.equal(result.winningScores.length, 0);

});


// ===================== PUBLICATION SAFEGUARDS =====================

const publicationGameweeks = [
    ...gameweeks,
    {
        gameweek: 5,
        finished: true,
        resultsStatus: "pending",
        dataChecked: true
    },
    {
        gameweek: 6,
        finished: true,
        resultsStatus: "published",
        dataChecked: false
    },
    {
        gameweek: 7,
        finished: false,
        resultsStatus: "published",
        dataChecked: true
    },
    {
        gameweek: 8,
        finished: true
    }
];

check("Finished legacy results remain prize eligible", () => {
    const result = getPrizeEligibleScores(
        players,
        publicationGameweeks,
        [makeScore(1, 1)]
    );

    assert.equal(result.length, 1);
});

check("Confirmed published results remain prize eligible", () => {
    const result = getPrizeEligibleScores(
        players,
        publicationGameweeks,
        [makeScore(1, 2)]
    );

    assert.equal(result.length, 1);
});

check("Finished pending results are excluded", () => {
    const result = getPrizeEligibleScores(
        players,
        publicationGameweeks,
        [makeScore(1, 5)]
    );

    assert.equal(result.length, 0);
});

check("Incomplete or unknown publication states are excluded", () => {
    const result = getPrizeEligibleScores(
        players,
        publicationGameweeks,
        [
            makeScore(1, 6),
            makeScore(1, 7),
            makeScore(1, 8)
        ]
    );

    assert.equal(result.length, 0);
});

check("Unpublished scores cannot win highest gameweek prize", () => {
    const result = calculateHighestGameweekPrize(
        players,
        publicationGameweeks,
        [
            makeScore(1, 1),
            ...[3, 5, 6, 7, 8].map(gameweek =>
                makeScore(2, gameweek, {
                    grossPoints: 999,
                    netPoints: 999,
                    leaguePoints: 999
                })
            )
        ]
    );

    assert.equal(result.highestPoints, 100);
    assert.equal(result.winners.length, 1);
    assert.equal(result.winners[0].playerId, 1);
});

check("Unpublished captain scores cannot win captain prize", () => {
    const result = calculateMysteryCaptainPrize(
        players,
        publicationGameweeks,
        [
            makeScore(1, 2),
            ...[3, 5, 6, 7, 8].map(gameweek =>
                makeScore(2, gameweek, {
                    captainPoints: 300
                })
            )
        ]
    );

    assert.equal(result.highestPoints, 20);
    assert.equal(result.winningScores.length, 1);
    assert.equal(result.winningScores[0].playerId, 1);
});


// ===================== FINAL RESULT ==========================

console.log("\n" + "=".repeat(60));
console.log("PRIZE CALCULATION REGRESSION COMPLETE");
console.log(`Checks passed: ${passed}/29`);
console.log("=".repeat(60));