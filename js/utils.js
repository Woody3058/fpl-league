// ===================== RESULTS PUBLICATION ==================

function isGameweekPublished(gameweek) {

    if (!gameweek || gameweek.finished !== true) {
        return false;
    }

    if (gameweek.resultsStatus === "legacy") {
        return true;
    }

    return (
        gameweek.resultsStatus === "published" &&
        gameweek.dataChecked === true
    );

}


function getPublishedScores(gameweeks, scores) {

    const publishedGameweeks = new Set(
        gameweeks
            .filter(isGameweekPublished)
            .map(row => row.gameweek)
    );

    return scores.filter(
        score => publishedGameweeks.has(score.gameweek)
    );

}


function getLatestPublishedGameweek(gameweeks) {

    return Math.max(
        0,
        ...gameweeks
            .filter(isGameweekPublished)
            .map(row => row.gameweek)
    );

}



// ===================== COMPETITION RANKING =====================

function getRankedPosition(value, index, previousValue, previousPosition) {

    if (previousValue !== null && value === previousValue) {
        return previousPosition;
    }

    return index + 1;
}

// ===================== PRIZE ELIGIBILITY ======================

function getPrizeEligibleScores(players, gameweeks, scores) {

    const eligiblePlayerIds = new Set(
        players.map(player => player.id)
    );

    return getPublishedScores(gameweeks, scores).filter(
        score => eligiblePlayerIds.has(score.playerId)
    );

}

// ===================== HIGHEST GAMEWEEK PRIZE =================

function calculateHighestGameweekPrize(players, gameweeks, scores) {

    const eligibleScores = getPrizeEligibleScores(
        players,
        gameweeks,
        scores
    ).filter(score => score.leaguePoints > 0);

    if (eligibleScores.length === 0) {
        return {
            highestPoints: null,
            winningScores: [],
            winners: []
        };
    }

    const highestPoints = Math.max(
        ...eligibleScores.map(score => score.leaguePoints)
    );

    const winningScores = eligibleScores.filter(
        score => score.leaguePoints === highestPoints
    );

    const winnerMap = new Map();

    for (const score of winningScores) {

        if (!winnerMap.has(score.playerId)) {

            const player = players.find(
                player => player.id === score.playerId
            );

            winnerMap.set(score.playerId, {
                playerId: score.playerId,
                playerName: player.name,
                gameweeks: []
            });

        }

        winnerMap.get(score.playerId)
            .gameweeks.push(score.gameweek);

    }

    const winners = Array.from(winnerMap.values())
        .map(winner => ({
            ...winner,
            gameweeks: [...new Set(winner.gameweeks)]
                .sort((a, b) => a - b),
            prizeShare: 1 / winnerMap.size
        }))
        .sort((a, b) =>
            a.playerName.localeCompare(b.playerName)
        );

    return {
        highestPoints,
        winningScores,
        winners
    };

}

// ===================== MYSTERY CAPTAIN PRIZE ==================

function calculateMysteryCaptainPrize(players, gameweeks, scores) {

    const eligibleScores = getPrizeEligibleScores(
        players,
        gameweeks,
        scores
    ).filter(score =>
        Number.isFinite(score.captainPoints) &&
        score.captainPoints > 0 &&
        Number.isFinite(score.captainMultiplier) &&
        score.captainMultiplier !== 3
    );

    if (eligibleScores.length === 0) {
        return {
            highestPoints: null,
            winningScores: []
        };
    }

    const highestPoints = Math.max(
        ...eligibleScores.map(score => score.captainPoints)
    );

    const winningScores = eligibleScores.filter(
        score => score.captainPoints === highestPoints
    );

    return {
        highestPoints,
        winningScores
    };

}

// ===================== SEASON CHIP SUMMARY ====================

function buildSeasonChipSummary(
    season,
    players,
    gameweeks,
    chips,
    chipAvailability
) {

    const chipOrder = {
        WC: 0,
        FH: 1,
        BB: 2,
        TC: 3
    };

    // Use season-specific availability windows.

    const windows = chipAvailability
        .filter(window => window.seasonId === season.id)
        .sort((a, b) =>
            a.chipSet - b.chipSet ||
            (chipOrder[a.chip] ?? 99) -
            (chipOrder[b.chip] ?? 99) ||
            a.chip.localeCompare(b.chip)
        );

    const chipSetNumbers = [
        ...new Set(windows.map(window => window.chipSet))
    ];

    const sets = chipSetNumbers.map(chipSet => {

        const setWindows = windows.filter(
            window => window.chipSet === chipSet
        );

        return {
            chipSet,
            startGameweek: Math.min(
                ...setWindows.map(window => window.startGameweek)
            ),
            endGameweek: Math.max(
                ...setWindows.map(window => window.endGameweek)
            ),
            windows: setWindows
        };

    });

    const completedGameweeks = new Set(
        gameweeks
            .filter(gameweek =>
                gameweek.seasonId === season.id &&
                gameweek.finished === true
            )
            .map(gameweek => gameweek.gameweek)
    );

    // Create an individual chip slot for every configured window.

    const rows = players.map(player => ({

        playerId: player.id,
        playerName: player.name,

        slots: windows.map(window => {

            let status = "not-recorded";

            if (season.currentGameweek < window.startGameweek) {

                status = "future";

            }
            else if (
                season.currentGameweek > window.endGameweek ||
                completedGameweeks.has(window.endGameweek)
            ) {

                status = "ended";

            }

            return {
                ...window,
                gameweeks: [],
                status
            };

        })

    }));

    const playerMap = new Map(
        rows.map(row => [row.playerId, row])
    );

    const unassignedUsages = [];

    // Allocate usage by chip type AND availability window.

    for (const usage of chips) {

        if (usage.seasonId !== season.id) {
            continue;
        }

        const player = playerMap.get(usage.playerId);

        if (!player) {
            continue;
        }

        const matchingSlots = player.slots.filter(slot =>
            slot.chip === usage.chip &&
            usage.gameweek >= slot.startGameweek &&
            usage.gameweek <= slot.endGameweek
        );

        if (matchingSlots.length !== 1) {

            unassignedUsages.push({
                ...usage,
                playerName: player.playerName
            });

            continue;

        }

        matchingSlots[0].gameweeks.push(usage.gameweek);

    }

    // Finalise each chip's recorded usage and status.

    for (const player of rows) {

        for (const slot of player.slots) {

            slot.gameweeks.sort((a, b) => a - b);

            if (slot.gameweeks.length === 1) {

                slot.status = "used";

            }
            else if (slot.gameweeks.length > 1) {

                slot.status = "multiple";

            }

        }

    }

    return {
        sets,
        rows,
        unassignedUsages
    };

}

// ===================== GAMEWEEK BEST CAPTAINS =================

function getGameweekCaptainLeaders(players, scores) {

    const playerMap = new Map(
        players.map(player => [player.id, player.name])
    );

    const validScores = scores.filter(score =>
        playerMap.has(score.playerId) &&
        Number.isFinite(score.captainPoints) &&
        Number.isFinite(score.captainMultiplier) &&
        score.captainMultiplier !== 3
    );

    if (validScores.length === 0) {

        return {
            highestPoints: null,
            groups: []
        };

    }

    const highestPoints = Math.max(
        ...validScores.map(score => score.captainPoints)
    );

    const leaders = validScores.filter(
        score => score.captainPoints === highestPoints
    );

    const captainGroups = new Map();

    for (const score of leaders) {

        const captain = score.captainName ?? null;

        if (!captainGroups.has(captain)) {

            captainGroups.set(captain, {
                captainName: captain ?? "Unknown captain",
                captainPoints: highestPoints,
                playerNames: []
            });

        }

        captainGroups.get(captain).playerNames.push(
            playerMap.get(score.playerId)
        );

    }

    const groups = Array.from(captainGroups.values());

    groups.forEach(group => {

        group.playerNames.sort(
            (a, b) => a.localeCompare(b)
        );

    });

    groups.sort((a, b) =>
        a.captainName.localeCompare(b.captainName)
    );

    return {
        highestPoints,
        groups
    };

}

// ===================== SEASON BEST CAPTAIN GROUPING ===========

function groupSeasonCaptainLeaders(players, winningScores) {

    const playerMap = new Map(
        players.map(player => [player.id, player.name])
    );

    const captainGroups = new Map();

    for (const score of winningScores) {

        const key = JSON.stringify([
            score.captainName,
            score.gameweek,
            score.captainPoints
        ]);

        if (!captainGroups.has(key)) {

            captainGroups.set(key, {
                captainName: score.captainName ?? "Unknown captain",
                gameweek: score.gameweek,
                captainPoints: score.captainPoints,
                playerNames: []
            });

        }

        captainGroups.get(key).playerNames.push(
            playerMap.get(score.playerId) ?? "Unknown"
        );

    }

    const groups = Array.from(captainGroups.values());

    groups.forEach(group => {

        group.playerNames.sort(
            (a, b) => a.localeCompare(b)
        );

    });

    groups.sort((a, b) =>
        a.gameweek - b.gameweek ||
        a.captainName.localeCompare(b.captainName)
    );

    return groups;

}