
const gameweekPageData = {
    season: null,
    players: [],
    gameweeks: [],
    selections: [],
    scores: [],
    chips: []
};

// =========================== STARTUP ===========================

async function startupGameweeks() {

    console.clear();
    console.log("gameweeks.js: startupGameweeks Called");

    try {
        await loadSeasonData();

        Object.assign(gameweekPageData, {
            season: appData.season,
            players: appData.players,
            gameweeks: appData.gameweeks,
            selections: appData.selections,
            scores: getPublishedScores(
                appData.gameweeks,
                appData.scores
            ),
            chips: appData.chips
        });

        document.getElementById("gameweekSeasonTitle").textContent = gameweekPageData.season.name;

        populateGameweekSummarySelector();

        const selector = document.getElementById("gameweekSummarySelector");

        selector.addEventListener(
            "change", () => {renderGameweekSummary(Number(selector.value));}
        );

        renderGameweekSummary(gameweekPageData.season.currentGameweek);

        console.log("Gameweeks page started successfully.");
    }
    catch(error) {
        console.error("Gameweeks page startup failed:", error);
    }

}

// ====================== GAMEWEEK SELECTOR ======================

function populateGameweekSummarySelector() {

    console.log("gameweeks.js: populateGameweekSummarySelector Called");

    const selector = document.getElementById("gameweekSummarySelector");

    selector.innerHTML = "";

    for (let gameweek = 1; gameweek <= gameweekPageData.season.currentGameweek; gameweek++) {

        const option = document.createElement("option");

        option.value = gameweek;
        option.textContent = `GW${gameweek}`;

        if (gameweek === gameweekPageData.season.currentGameweek) {
            option.selected = true;
        }

        selector.appendChild(option);
    }
}

// ==========================================
// RENDER GAMEWEEK
// ==========================================

function renderGameweekSummary(gameweek) {

    console.log("gameweeks.js: renderGameweekSummary Called");

    document.getElementById("gameweekSelectedNumber").textContent = `GW${gameweek}`;

    const activePlayerIds = new Set(
        gameweekPageData.players.map(player => player.id)
    );

    const currentScores = gameweekPageData.scores.filter(
        score =>
            score.gameweek === gameweek &&
            activePlayerIds.has(score.playerId)
    );

    const metadata = gameweekPageData.gameweeks.find(
        row => row.gameweek === gameweek
    );

    const published = isGameweekPublished(metadata);

    const statusElement = document.getElementById(
        "gameweekPublicationStatus"
    );

    if (published) {

        statusElement.textContent =
            metadata.resultsStatus === "legacy"
                ? "Historical results"
                : "Final results published";

    }
    else {

        statusElement.textContent =
            metadata?.selectionsLastImportedAt
                ? "Selections imported - final results pending"
                : "Awaiting selections and final results";

    }

    statusElement.className = published
        ? metadata.resultsStatus === "legacy"
            ? "gameweek-status-legacy"
            : "gameweek-status-published"
        : "gameweek-status-pending";

    // Explain cumulative standings while final results
    // for the selected gameweek remain unpublished.

    let overallNote = "";

    if (!published) {

        const latestPublishedGameweek =
            getLatestPublishedGameweek(
                gameweekPageData.gameweeks.filter(
                    row => row.gameweek <= gameweek
                )
            );

        overallNote = latestPublishedGameweek > 0
            ? `Overall standings include published results through GW${latestPublishedGameweek}.`
            : "No final gameweek results have been published.";
    }

    statusElement.title = overallNote;

    // Update the existing contextual note in the browser.
    const overallNoteElement = document.getElementById(
        "gameweekOverallNote"
    );

    if (overallNoteElement) {
        overallNoteElement.textContent = overallNote;
        overallNoteElement.hidden = !overallNote;
    }

    const visibleScores = published ? currentScores : [];

    renderGameweekTopScorer(visibleScores);
    renderGameweekBestCaptain(visibleScores);
    renderGameweekResults(gameweek, visibleScores);

    if (!published) {

        [
            "gameweekTopScorerDetails",
            "gameweekBestCaptainDetails",
            "gameweekBiggestMoverDetails"
        ].forEach(id => {

            document.getElementById(id).textContent =
                "Awaiting final results";

        });

    }
}

// ==========================================
// TOP SCORER
// ==========================================

function renderGameweekTopScorer(scores) {

    console.log("gameweeks.js: renderGameweekTopScorer Called");

    const nameElement = document.getElementById("gameweekTopScorer");
    const detailsElement = document.getElementById("gameweekTopScorerDetails");

    if (scores.length === 0) {
        nameElement.textContent = "—";
        detailsElement.textContent = "No scores";
        return;
    }

    const highestPoints = Math.max(
        ...scores.map(score => score.leaguePoints)
    );

    const leaders = scores.filter(
        score => score.leaguePoints === highestPoints
    );

    const names = leaders.map(score => {
                const player = gameweekPageData.players.find(
                        player => player.id === score.playerId);
                return (
                    player?.name ??
                    "Unknown"
                );
            }
        );

    nameElement.textContent = names.length > 1 ? `Tied: ${names.join(" / ")}` : names[0];
    detailsElement.textContent = `${highestPoints} points`;
}

// ==========================================
// BEST CAPTAIN
// ==========================================

function renderGameweekBestCaptain(scores) {

    console.log("gameweeks.js: renderGameweekBestCaptain Called");

    const nameElement = document.getElementById(
        "gameweekBestCaptain"
    );

    const detailsElement = document.getElementById(
        "gameweekBestCaptainDetails"
    );

    const result = getGameweekCaptainLeaders(
        gameweekPageData.players,
        scores
    );

    if (result.groups.length === 0) {

        nameElement.textContent = "—";
        detailsElement.textContent = "No captain data";

        return;

    }

    nameElement.innerHTML = "";

    result.groups.forEach(group => {

        const captainBlock = document.createElement("div");

        captainBlock.className = "gameweeks-captain-leader";

        const captainHeading = document.createElement("div");

        captainHeading.className =
            "gameweeks-captain-leader-name";

        captainHeading.textContent =
            `${group.captainName} · ${group.captainPoints} pts`;

        const playerNames = document.createElement("div");

        playerNames.className =
            "gameweeks-captain-leader-details";

        playerNames.textContent =
            group.playerNames.join(", ");

        captainBlock.appendChild(captainHeading);
        captainBlock.appendChild(playerNames);

        nameElement.appendChild(captainBlock);

    });

    detailsElement.textContent = "";

}

// ==========================================
// RESULTS TABLE
// ==========================================

function getGameweekCaptainDisplay(selection, score, chip) {

    let captain = selection?.captainName ??
        score?.captainName ?? "\u2014";

    let viceCaptain = selection?.viceCaptainName ??
        "\u2014";

    if (!score?.captainName) {
        return { captain, viceCaptain };
    }

    const effectiveName = score.captainName;

    let effectiveText = effectiveName;

    if (Number.isFinite(score.captainPoints)) {

        effectiveText += ` (${score.captainPoints} pts)`;

    }

    if (
        score.captainMultiplier === 3 &&
        chip !== "TC"
    ) {
        effectiveText += " \u00b7 TC";
    }

    if (!selection || effectiveName === selection.captainName) {

        captain = effectiveText;

    }
    else if (effectiveName === selection.viceCaptainName) {

        viceCaptain = effectiveText + " [C]";

    }
    else {

        captain += ` [Effective: ${effectiveText}]`;

    }

    return { captain, viceCaptain };

}

function renderGameweekResults(gameweek, scores) {

    console.log("gameweeks.js: renderGameweekResults Called");

    const tbody = document.querySelector("#gameweekResultsTable tbody");

    if (!tbody) {
        return;
    }

    tbody.innerHTML = "";

    const metadata = gameweekPageData.gameweeks.find(
        row => row.gameweek === gameweek
    );

    scores = isGameweekPublished(metadata)
        ? scores.filter(score => score.gameweek === gameweek)
        : [];

    const overallStandings = getOverallStandingsAtGameweek(gameweek);

    const previousStandings = gameweek > 1
        ? getOverallStandingsAtGameweek(gameweek - 1)
        : null;

    const rows = gameweekPageData.players.map(player => {

        const score = scores.find(
            item => item.playerId === player.id
        ) ?? null;

        const overall = overallStandings.find(
            item => item.playerId === player.id
        );

        const movementData = getPlayerMovement(
            player.id,
            overallStandings,
            previousStandings
        );

        const chip = gameweekPageData.chips.find(
            item =>
                item.playerId === player.id &&
                item.gameweek === gameweek
        );

        const selection = gameweekPageData.selections.find(
            item =>
                item.playerId === player.id &&
                item.gameweek === gameweek
        ) ?? null;

        return {
            playerName: player.name,
            selection,
            score,
            overallPoints: overall?.totalPoints ?? 0,
            overallPosition: overall?.position ?? null,
            movement: score ? movementData.movement : null,
            chip: chip?.chip ?? null
        };

    });

    const hasAdjustments = rows.some(
        row => row.score && row.score.adjustment !== 0
    );

    document.getElementById("gameweekAdjustmentHeading")
        .hidden = !hasAdjustments;

    document.getElementById("gameweekLeagueHeading")
        .hidden = !hasAdjustments;

    // Rank scored players first. Missing scores remain unranked.

    rows.sort((a, b) => {

        if (a.score === null && b.score !== null) {
            return 1;
        }

        if (a.score !== null && b.score === null) {
            return -1;
        }

        if (a.score && b.score) {

            const difference =
                b.score.leaguePoints - a.score.leaguePoints;

            if (difference !== 0) {
                return difference;
            }
        }

        return a.playerName.localeCompare(b.playerName);

    });

    let previousPoints = null;
    let previousPosition = 0;

    const chipNames = {
        WC: "Wildcard",
        FH: "Free Hit",
        BB: "Bench Boost",
        TC: "Triple Captain"
    };

    rows.forEach((row, index) => {

        const score = row.score;

        let position = null;

        if (score) {

            position = getRankedPosition(
                score.leaguePoints,
                index,
                previousPoints,
                previousPosition
            );

            previousPoints = score.leaguePoints;
            previousPosition = position;

        }

        const captainDisplay = getGameweekCaptainDisplay(
            row.selection,
            score,
            row.chip
        );

        const tr = document.createElement("tr");

        function addCell(value, centered = false, bold = false) {

            const cell = tr.insertCell();

            if (centered) {

                cell.classList.add("gameweek-centered");

            }

            if (bold) {

                const strong = document.createElement("strong");
                strong.textContent = value;
                cell.appendChild(strong);

            }
            else {

                cell.textContent = value;

            }

            return cell;

        }

        addCell(position ?? "—", true);
        addCell(row.playerName);

        addCell(score?.grossPoints ?? "—", true);

        addCell(
            score
                ? (score.transferCost > 0
                    ? `-${score.transferCost}`
                    : 0)
                : "—",
            true
        );

        addCell(
            score?.netPoints ?? "—",
            true,
            !hasAdjustments
        );

        if (hasAdjustments) {

            addCell(
                score
                    ? (score.adjustment > 0
                        ? `+${score.adjustment}`
                        : score.adjustment)
                    : "—",
                true
            );

            addCell(score?.leaguePoints ?? "—", true, true);

        }

        addCell(
            row.overallPosition !== null
                ? `${row.overallPosition} · ${row.overallPoints} pts`
                : "—",
            true
        );

        addCell(formatPlayerMovement(row.movement), true);

        addCell(captainDisplay.captain);
        addCell(captainDisplay.viceCaptain);

        const chipCell = addCell(row.chip ?? "—", true);

        if (row.chip) {

            chipCell.title = chipNames[row.chip] ?? row.chip;

        }

        tbody.appendChild(tr);

    });

    renderGameweekBiggestMover(
        rows.filter(row => row.score !== null),
        gameweek
    );

}

// ==========================================
// GET OVERALL STANDINGS AT GAMEWEEK
// ==========================================

function getOverallStandingsAtGameweek(gameweek) {

    console.log("gameweeks.js: getOverallStandingsAtGameweek Called");

    const publishedScores = getPublishedScores(
        gameweekPageData.gameweeks,
        gameweekPageData.scores
    );

    const standings = gameweekPageData.players.map(player => {
                const totalPoints = publishedScores
                        .filter(score => score.playerId === player.id && score.gameweek <= gameweek)
                        .reduce((total, score) => total + score.leaguePoints, 0);
                    return {
                        playerId:
                            player.id,
                        playerName:
                            player.name,
                        totalPoints:
                            totalPoints,
                        position:
                            null
                };
            }
        );

    // ======================================
    // SORT BY OVERALL POINTS
    // ======================================

    standings.sort((a, b) => {
            if (b.totalPoints !== a.totalPoints) {
                return (b.totalPoints - a.totalPoints);
            }
            return (a.playerName.localeCompare(b.playerName));
        }
    );


    // ======================================
    // ASSIGN RANKS WITH TIES
    // ======================================
    //
    // Example:
    // 1, 2, 3, 3, 5
    // ======================================

    let previousPoints = null;
    let previousPosition = 0;

    standings.forEach((player, index) => {
            let position = index + 1;

            if (previousPoints !== null && player.totalPoints === previousPoints) {
                position = previousPosition;
            }

            player.position = position;
            previousPoints = player.totalPoints;
            previousPosition = position;
        }
    );
    return standings;
}

// ==========================================
// GET PLAYER MOVEMENT
// ==========================================

function getPlayerMovement(playerId, currentStandings, previousStandings) {

    console.log("gameweeks.js: getPlayerMovement Called");

    // GW1 has no previous position.

    if (!previousStandings) {
        return {
            movement: 0,
            previousPosition: null,
            currentPosition: null
        };
    }

    const currentPlayer = currentStandings.find(player => player.playerId === playerId);
    const previousPlayer = previousStandings.find(player => player.playerId === playerId);

    if (!currentPlayer || !previousPlayer) {
        return {
            movement: 0,
            previousPosition: null,
            currentPosition: null
        };
    }

    // Positive number = moved UP.
    //
    // Previous 7th → Current 4th
    // 7 - 4 = +3

    const movement = previousPlayer.position - currentPlayer.position;

    return {
        movement: movement,
        previousPosition: previousPlayer.position,
        currentPosition: currentPlayer.position
    };
}

// ==========================================
// FORMAT POSITION MOVEMENT
// ==========================================

function formatPlayerMovement(movement) {

    console.log("gameweeks.js: formatPlayerMovement Called");

    if (movement > 0) {
        return (`↑ ${movement}`);
    }

    if (movement < 0) {
        return (`↓ ${Math.abs(movement)}`);
    }

    return "—";
}

// ==========================================
// BIGGEST MOVER
// ==========================================

function renderGameweekBiggestMover(rows, gameweek) {

    console.log("gameweeks.js: renderGameweekBiggestMover Called");

    const nameElement = document.getElementById("gameweekBiggestMover");
    const detailsElement = document.getElementById("gameweekBiggestMoverDetails");

    if (!nameElement || !detailsElement) {
        return;
    }

    // ======================================
    // GW1 HAS NO PREVIOUS STANDINGS
    // ======================================

    if (gameweek <= 1) {
        nameElement.textContent = "—";
        detailsElement.textContent = "Available from GW2";
        return;
    }

    // ======================================
    // FIND BIGGEST POSITIVE MOVEMENT
    // ======================================

    const biggestMovement = Math.max(...rows.map(player => player.movement));

    if (biggestMovement <= 0) {
        nameElement.textContent = "—";
        detailsElement.textContent = "No upward movement";
        return;
    }

    const movers = rows.filter(player => player.movement === biggestMovement);
    const names = movers.map(player => player.playerName);

    nameElement.textContent = names.length > 1 ? `Tied: ${names.join(" / ")}` : names[0];
    detailsElement.textContent = `↑ ${biggestMovement} ` + `${biggestMovement === 1 ? "place" : "places"}`;
}

startupGameweeks();