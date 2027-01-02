
// =========================== STARTUP ===========================
async function startup() {

    console.clear();
    console.log("Starting application...");

    try {
        await loadSeasonData();

        document.getElementById("seasonTitle").textContent = `${appData.season.name} — Gameweek ${appData.season.currentGameweek}`;
        const latestPublishedGameweek = getLatestPublishedGameweek(
            appData.gameweeks
        );

        document.getElementById("overallLeagueGameweek").textContent =
            latestPublishedGameweek > 0
                ? `Gameweek ${latestPublishedGameweek}`
                : "Awaiting results";

        console.log("Gameweek = ", appData.season.currentGameweek);

        const competitionData = loadPeriodCompetition();

        renderSeasonPrizeLeaders(competitionData.competition);
        renderOverallLeague();
        renderSeasonChipUsage();
        renderCompetition(competitionData.competition);

        console.log("Application started successfully.");

    }
    catch(error) {
        console.error("Application startup failed:", error);

    }

}

// ===================== PRIZE TRACKER PANEL =====================

function renderSeasonPrizeLeaders(competition) {

    console.log("app.js: renderSeasonPrizeLeaders Called");

    // ==========================================
    // OVERALL LEADER
    // ==========================================

    const overallLeaderElement = document.getElementById("overallPrizeLeader");
    const overallDetailsElement = document.getElementById("overallPrizeDetails");

    if (overallLeaderElement && overallDetailsElement) {

        const publishedScores = getPublishedScores(
            appData.gameweeks,
            appData.scores
        );

        const playerTotals = appData.players.map(player => {const total = publishedScores
                                .filter(score => score.playerId === player.id)
                                .reduce((sum, score) => sum + score.leaguePoints, 0);
                            return {
                                playerId: player.id,
                                playerName: player.name,
                                points: total
                            };
                        }
                    );

        const highestOverallPoints = Math.max(...playerTotals.map(player => player.points));

        if (highestOverallPoints <= 0) {
            overallLeaderElement.textContent = "—";
            overallDetailsElement.textContent = "No scores yet";
        }
        else {
            const overallLeaders = playerTotals.filter(player => player.points === highestOverallPoints);
            const names = overallLeaders.map(player => player.playerName);

            overallLeaderElement.textContent = names.length > 1
                    ? `Tied: ${names.join(" / ")}`
                    : names[0] ?? "—";

            overallDetailsElement.textContent = `${highestOverallPoints} points`;
        }
    }

    // ==========================================
    // CURRENT PERIOD LEADER
    // ==========================================

    const periodLeaderElement = document.getElementById("periodPrizeLeader");
    const periodDetailsElement = document.getElementById("periodPrizeDetails");

    if (periodLeaderElement && periodDetailsElement) {
        const currentPeriod = competition.periods.find(
            period => period.status === "current"
        );

        if (!currentPeriod) {
            periodLeaderElement.textContent = "—";
            periodDetailsElement.textContent = "No active period";
        }
        else {
            const periodPlayers = currentPeriod.players ??[];

            if (periodPlayers.length === 0) {
                periodLeaderElement.textContent = "—";
                periodDetailsElement.textContent = `P${currentPeriod.period} — No scores yet`;
            }
            else {
                const highestPeriodPoints = Math.max(...periodPlayers.map(player => Number(player.points) || 0));

                if (highestPeriodPoints <= 0) {
                    periodLeaderElement.textContent = "—";
                    periodDetailsElement.textContent = `P${currentPeriod.period} — No scores yet`;
                }
                else {
                    const periodLeaders = periodPlayers.filter(player => (Number(player.points) || 0) === highestPeriodPoints);
                    const names = periodLeaders.map(player => player.playerName);

                    periodLeaderElement.textContent =
                        names.length > 1
                            ? `Tied: ${names.join(" / ")}`
                            : names[0] ?? "—";

                    periodDetailsElement.textContent =
                        `P${currentPeriod.period}: ` +
                        `GW${currentPeriod.startGameweek} to ${currentPeriod.endGameweek} · ` +
                        `${highestPeriodPoints} points`;
                }
            }
        }
    }

    // ================= HIGHEST GAMEWEEK PRIZE =================

    const highestGameweekLeaderElement =
        document.getElementById("highestGameweekLeader");

    const highestGameweekDetailsElement =
        document.getElementById("highestGameweekDetails");

    if (
        highestGameweekLeaderElement &&
        highestGameweekDetailsElement
    ) {

        const result = calculateHighestGameweekPrize(
            appData.players,
            appData.gameweeks,
            appData.scores
        );

        if (result.winners.length === 0) {

            highestGameweekLeaderElement.textContent = "—";

            highestGameweekDetailsElement.textContent =
                "No completed gameweek scores yet";

        } else {

            const names = result.winners.map(
                winner => winner.playerName
            );

            const gameweeks = [
                ...new Set(
                    result.winningScores.map(
                        score => score.gameweek
                    )
                )
            ].sort((a, b) => a - b);

            highestGameweekLeaderElement.textContent =
                names.length > 1
                    ? `Tied: ${names.join(" / ")}`
                    : names[0];

            highestGameweekDetailsElement.textContent =
                `${result.highestPoints} points — ` +
                gameweeks.map(gw => `GW${gw}`).join(" / ");

        }

    }

    // ==========================================
    // BEST CAPTAIN PICK
    // ==========================================

    const captainLeaderElement = document.getElementById("captainPrizeLeader");
    const captainDetailsElement = document.getElementById("captainPrizeDetails");

    if (captainLeaderElement && captainDetailsElement) {

        const captainResult = calculateMysteryCaptainPrize(
            appData.players,
            appData.gameweeks,
            appData.scores
        );

        const highestCaptainPoints = captainResult.highestPoints;
        const captainLeaders = captainResult.winningScores;

        if (highestCaptainPoints === null || captainLeaders.length === 0) {
            captainLeaderElement.textContent = "—";
            captainDetailsElement.textContent = "No captain data yet";
        }
        else {
            captainLeaderElement.innerHTML = "";

            const captainGroups = groupSeasonCaptainLeaders(
                appData.players,
                captainLeaders
            );

            captainGroups.forEach(group => {

                const captainBlock = document.createElement("div");

                captainBlock.className = "season-captain-leader";

                const headingElement = document.createElement("div");

                headingElement.className =
                    "season-captain-leader-name";

                headingElement.textContent =
                    `${group.captainName} · ` +
                    `GW${group.gameweek} · ` +
                    `${group.captainPoints} pts`;

                const namesElement = document.createElement("div");

                namesElement.className =
                    "season-captain-leader-details";

                namesElement.textContent =
                    group.playerNames.join(", ");

                captainBlock.appendChild(headingElement);
                captainBlock.appendChild(namesElement);

                captainLeaderElement.appendChild(captainBlock);

            });

            captainDetailsElement.textContent = "";
        }
    }
}

// ===================== OVERALL LEAGUE TABLE ====================

function renderOverallLeague() {

    console.log("app.js: renderOverallLeague Called");

    const tableBody = document.querySelector("#overallTable tbody");
    tableBody.innerHTML = "";

    const league = getOverallLeague(
        appData.players,
        appData.scores
    );

    const hasAdjustments = league.some(
        player => player.adjustment !== 0
    );

    document.getElementById("overallAdjustmentHeading")
        .hidden = !hasAdjustments;

    document.getElementById("overallLeagueHeading")
        .hidden = !hasAdjustments;

    let previousTotal = null;
    let previousPosition = 0;

    league.forEach((player, index) => {

        const position = getRankedPosition(
            player.total,
            index,
            previousTotal,
            previousPosition
        );

        previousTotal = player.total;
        previousPosition = position;

        const isLeader = position === 1 && player.total > 0;

        const row = document.createElement("tr");

        function addCell(value, bold = false) {

            const cell = row.insertCell();

            if (bold) {

                const strong = document.createElement("strong");
                strong.textContent = value;
                cell.appendChild(strong);

            }
            else {

                cell.textContent = value;

            }
        }

        addCell(position);
        addCell(player.name);
        addCell(player.grossPoints);

        addCell(
            player.transferCost > 0
                ? `-${player.transferCost}`
                : 0
        );

        addCell(player.netPoints, !hasAdjustments);

        if (hasAdjustments) {

            addCell(
                player.adjustment > 0
                    ? `+${player.adjustment}`
                    : player.adjustment
            );

            addCell(player.total, true);

        }

        if (isLeader) {

            row.classList.add("overall-season-winner");

        }

        tableBody.appendChild(row);

    });

}

function getOverallLeague(
    players,
    scores,
    gameweeks = appData.gameweeks
) {

    console.log("app.js: getOverallLeague Called");

    const publishedScores = getPublishedScores(gameweeks, scores);

    const league = players.map(player => {

        const totals = publishedScores
            .filter(score => score.playerId === player.id)
            .reduce((totals, score) => {

                totals.grossPoints += score.grossPoints;
                totals.transferCost += score.transferCost;
                totals.netPoints += score.netPoints;
                totals.adjustment += score.adjustment;
                totals.total += score.leaguePoints;

                return totals;

            }, {
                grossPoints: 0,
                transferCost: 0,
                netPoints: 0,
                adjustment: 0,
                total: 0
            });

        return {
            id: player.id,
            name: player.name,
            ...totals
        };

    });

    league.sort((a, b) => b.total - a.total);

    return league;

}

// ===================== SEASON CHIP USAGE ======================

function renderSeasonChipUsage() {

    console.log("app.js: renderSeasonChipUsage Called");

    const table = document.getElementById("seasonChipTable");

    const tableContainer = document.getElementById(
        "seasonChipTableContainer"
    );

    const message = document.getElementById(
        "seasonChipUsageMessage"
    );

    const legend = document.getElementById(
        "seasonChipLegend"
    );

    const warning = document.getElementById(
        "seasonChipUnassignedMessage"
    );

    const thead = table.querySelector("thead");
    const tbody = table.querySelector("tbody");

    thead.innerHTML = "";
    tbody.innerHTML = "";

    const players = getOverallLeague(
        appData.players,
        appData.scores
    );

    const summary = buildSeasonChipSummary(
        appData.season,
        players,
        appData.gameweeks,
        appData.chips,
        appData.chipAvailability
    );

    const hasConfiguration = summary.sets.length > 0;

    tableContainer.hidden = !hasConfiguration;
    legend.hidden = !hasConfiguration;
    message.hidden = hasConfiguration;

    message.textContent =
        "Chip availability has not been configured for this season.";

    warning.hidden = summary.unassignedUsages.length === 0;

    warning.textContent = summary.unassignedUsages.length > 0
        ? "Chip usage outside configured windows: " +
            summary.unassignedUsages.map(usage =>
                `${usage.playerName} — ${usage.chip} GW${usage.gameweek}`
            ).join("; ")
        : "";

    if (!hasConfiguration) {
        return;
    }

    const chipNames = {
        WC: "Wildcard",
        FH: "Free Hit",
        BB: "Bench Boost",
        TC: "Triple Captain"
    };

    // ==========================================
    // GROUPED CHIP SET HEADINGS
    // ==========================================

    const setHeadingRow = document.createElement("tr");

    const playerHeading = document.createElement("th");

    playerHeading.textContent = "Player";
    playerHeading.rowSpan = 2;
    playerHeading.scope = "col";
    playerHeading.className = "season-chip-player";

    setHeadingRow.appendChild(playerHeading);

    summary.sets.forEach(set => {

        const heading = document.createElement("th");

        heading.colSpan = set.windows.length;

        heading.className = "season-chip-set-heading";

        heading.textContent =
            `Set ${set.chipSet} · ` +
            `GW${set.startGameweek}–${set.endGameweek}`;

        setHeadingRow.appendChild(heading);

    });

    thead.appendChild(setHeadingRow);

    // ==========================================
    // INDIVIDUAL CHIP HEADINGS
    // ==========================================

    const chipHeadingRow = document.createElement("tr");

    summary.sets.forEach(set => {

        set.windows.forEach(window => {

            const heading = document.createElement("th");

            heading.scope = "col";
            heading.textContent = window.chip;

            heading.title =
                `${chipNames[window.chip] ?? window.chip}: ` +
                `GW${window.startGameweek}–${window.endGameweek}`;

            chipHeadingRow.appendChild(heading);

        });

    });

    thead.appendChild(chipHeadingRow);

    // ==========================================
    // PLAYER CHIP USAGE
    // ==========================================

    summary.rows.forEach(player => {

        const row = document.createElement("tr");

        const playerCell = row.insertCell();

        playerCell.className = "season-chip-player";
        playerCell.textContent = player.playerName;

        player.slots.forEach(slot => {

            const cell = row.insertCell();

            const badge = document.createElement("span");

            badge.className =
                `season-chip-status season-chip-${slot.status}`;

            const chipName = chipNames[slot.chip] ?? slot.chip;

            const windowText =
                `Set ${slot.chipSet}: ` +
                `GW${slot.startGameweek}–${slot.endGameweek}`;

            switch (slot.status) {

                case "used":

                    badge.textContent = `GW${slot.gameweeks[0]}`;

                    badge.title =
                        `${chipName} used in GW${slot.gameweeks[0]}`;

                    break;

                case "multiple":

                    badge.textContent = slot.gameweeks
                        .map(gameweek => `GW${gameweek}`)
                        .join(" / ");

                    badge.title =
                        `${chipName}: Multiple recorded uses`;

                    break;

                case "future":

                    badge.textContent = "🔒";

                    badge.setAttribute("role", "img");
                    badge.setAttribute(
                        "aria-label",
                        "Not yet available"
                    );

                    badge.title =
                        `${chipName} — ${windowText} — Not yet available`;

                    break;

                case "ended":

                    badge.textContent = "Ended";

                    badge.title =
                        `${chipName} — ${windowText} — Window ended`;

                    break;

                default:

                    badge.textContent = "—";

                    badge.title =
                        `${chipName} — No usage recorded`;

                    break;

            }

            cell.appendChild(badge);

        });

        tbody.appendChild(row);

    });

}

// ================== PERIOD COMPETITION TABLE ===================

function renderCompetition(competition) {

    console.log("app.js: renderCompetition Called");

    const table = document.querySelector("#competitionTable");

    if (!table) {
        console.error("competitionTable not found");
        return;
    }

    const thead = table.querySelector("thead");
    const tbody = table.querySelector("tbody");

    if (!thead || !tbody) {
        console.error("Competition table head/body not found");
        return;
    }

    tbody.innerHTML = "";

    // ==========================================
    // TABLE HEADINGS
    // ==========================================

    let headingHTML = `
        <tr>
            <th>
                Pos
            </th>

            <th>
                Player
            </th>
    `;

    competition.periods.forEach(period => {
            const status = period.status;

            let statusText = "Future";

            if (status === "completed") {
                statusText = "Completed";
            }
            else if (
                status === "current"
            ) {
                statusText = "In Progress";
            }

            headingHTML += `
                <th class="competition-period-${status}">
                    P${period.period}
                    <br>
                        <small>
                            GW${period.startGameweek} – ${period.endGameweek}
                        </small>
                    <br>

                    <span class="competition-period-status">
                        ${statusText}
                    </span>
                </th>
            `;
        }
    );

    headingHTML += `
            <th>
                Period Wins
            </th>
        </tr>
    `;

    thead.innerHTML = headingHTML;

    // ==========================================
    // FIND CURRENT PERIOD
    // ==========================================

    const currentPeriodIndex = competition.periods.findIndex(
        period => period.status === "current"
    );

    // ==========================================
    // BUILD PLAYER DATA
    // ==========================================

    const players = [];

    competition.runningTotals.forEach(running => {const playerPeriods = competition.periods.map(period => {return (period.players.find(player => player.playerId === running.playerId));});

            let currentPeriodPoints = 0;

            if (currentPeriodIndex >= 0) {
                currentPeriodPoints = Number(playerPeriods[currentPeriodIndex]?.points) || 0;
            }

            players.push({
                playerId:
                    running.playerId,
                playerName:
                    running.playerName,
                total:
                    Number(running.wins) || 0,
                currentPeriodPoints:
                    currentPeriodPoints,
                periods:
                    playerPeriods
            });
        }
    );

    // ==========================================
    // SORT PLAYERS
    // ==========================================
    //
    // 1. Current period score
    // 2. Period wins
    // 3. Player name
    // ==========================================

    players.sort((a, b) => {

            if (b.currentPeriodPoints !== a.currentPeriodPoints) {
                return (b.currentPeriodPoints - a.currentPeriodPoints
                );
            }

            if (b.total !== a.total) {
                return (b.total - a.total);
            }

            return (a.playerName.localeCompare( b.playerName));
        }
    );

    // ==========================================
    // RENDER PLAYERS
    // ==========================================

    let previousPlayer = null;
    let previousPosition = 0;

    players.forEach((player, index) => {
            const row = document.createElement("tr");

            // ======================================
            // POSITION
            // ======================================

            let position = index + 1;

            if (previousPlayer && player.total === previousPlayer.total && player.currentPeriodPoints === previousPlayer.currentPeriodPoints) {
                position = previousPosition;
            }

            previousPlayer = player;
            previousPosition = position;

            const isLeader = position === 1 && (player.total > 0 || player.currentPeriodPoints > 0);

            // ======================================
            // BASIC COLUMNS
            // ======================================

            let html = `
                <td class="competition-position">
                    ${isLeader ? `${position}` : position
                    }
                </td>

                <td class="competition-player">
                    ${player.playerName}
                </td>
            `;

            // ======================================
            // PERIOD COLUMNS
            // ======================================

            player.periods.forEach((periodPlayer, periodIndex) => {
                    const period = competition.periods[periodIndex];

                    const periodStatus = period.status;

                    // ==================================
                    // NO DATA
                    // ==================================

                    if (!periodPlayer || periodPlayer.points === 0) {

                        html += `
                            <td class="competition-empty competition-cell-${periodStatus}">
                                —
                            </td>
                        `;
                        return;
                    }

                    // ==================================
                    // PERIOD WINNER
                    // ==================================

                    if (periodPlayer.won) {

                        html += `
                            <td class="competition-winner competition-cell-${periodStatus}">
                                <strong>
                                    ${periodPlayer.points}
                                </strong>
                            </td>
                        `;
                        return;
                    }

                    // ==================================
                    // NORMAL / IN-PROGRESS SCORE
                    // ==================================

                    html += `
                        <td class="competition-score competition-cell-${periodStatus}">
                            <small>
                                ${periodPlayer.points}
                            </small>
                        </td>
                    `;
                }
            );

            // ======================================
            // PERIOD WINS
            // ======================================

        html += `
            <td class="competition-total">
                <strong>
                    ${player.total}
                </strong>
            </td>
        `;

        row.innerHTML = html;

        tbody.appendChild(row);}
    );
}

function loadPeriodCompetition() {

    console.log("app.js: loadPeriodCompetition Called");

    const competition = calculatePeriodCompetition(appData.season, appData.players, appData.scores);

    return {
        season:
            appData.season,
        competition:
            competition
    };
}

function calculatePeriodCompetition(
    season,
    players,
    scores,
    gameweeks = appData.gameweeks
) {

    console.log("app.js: calculatePeriodCompetition Called");

    scores = getPublishedScores(gameweeks, scores);

    const publishedGameweeks = new Set(
        gameweeks
            .filter(isGameweekPublished)
            .map(gameweek => gameweek.gameweek)
    );

    // ==========================================
    // BUILD PERIODS
    // ==========================================

    const periods = [];
    let periodNumber = 1;
    let gameweek = 1;

    while (gameweek <= season.totalGameweeks) {
        const remaining = season.totalGameweeks - gameweek + 1;
        const periodLength = remaining === 2 ? 2 : 4;
        const startGameweek = gameweek;
        const endGameweek = Math.min(gameweek + periodLength - 1, season.totalGameweeks);

        periods.push({
            period:
                periodNumber,
            startGameweek:
                startGameweek,
            endGameweek:
                endGameweek
        });

        gameweek = endGameweek + 1;
        periodNumber++;
    }

    // ==========================================
    // CALCULATE EACH PERIOD
    // ==========================================

    const results = periods.map(period => {const periodPlayers = players.map(
                    player => {const playerScores = scores.filter(
                        score =>
                            score.playerId ===  player.id && score.gameweek >=  period.startGameweek && score.gameweek <= period.endGameweek);

                        const points = playerScores.reduce(
                            (total, score) => total + score.leaguePoints,
                            0
                        );

                        return {
                            playerId:
                                player.id,
                            playerName:
                                player.name,
                            points:
                                points,
                            period:
                                period.period,
                            startGameweek:
                                period.startGameweek,
                            endGameweek:
                                period.endGameweek,
                            won:
                                false,
                            periodPoints:
                                0
                        };
                    }
                );

            // ==========================================
            // DOES THIS PERIOD HAVE ANY SCORES?
            // ==========================================

            const hasScores = periodPlayers.some(player =>
                                scores.some(
                                    score =>
                                        score.playerId === player.playerId && score.gameweek >= period.startGameweek && score.gameweek <= period.endGameweek
                                )
                            );

            // ==========================================
            // DOES THIS PERIOD HAVE ANY ACTUAL POINTS?
            // ==========================================

            const hasPoints = periodPlayers.some(player => player.points !== 0);

            // ==========================================
            // HAS THE PERIOD FINISHED?
            // ==========================================

            let periodCompleted = true;

            for (
                let gw = period.startGameweek;
                gw <= period.endGameweek;
                gw++
            ) {
                if (!publishedGameweeks.has(gw)) {
                    periodCompleted = false;
                    break;
                }
            }

            const status = periodCompleted
                ? "completed"
                : season.currentGameweek >= period.startGameweek
                    ? "current"
                    : "future";

            // ==========================================
            // FIND WINNER(S)
            // ==========================================

            if (hasScores && hasPoints && periodCompleted) {
                const highestPoints = Math.max(...periodPlayers.map(player => player.points));
                const winners = periodPlayers.filter(player => player.points === highestPoints);
                const pointsPerWinner = 1 / winners.length;

                periodPlayers.forEach(player => {
                        if (player.points === highestPoints) {
                            player.won = true;
                            player.periodPoints = pointsPerWinner;
                        }
                    }
                );
            }

            // ==========================================
            // RETURN PERIOD
            // ==========================================

            return {
                period:
                    period.period,
                startGameweek:
                    period.startGameweek,
                endGameweek:
                    period.endGameweek,
                status,
                players:
                    periodPlayers
            };
        }
    );

    // ==========================================
    // RUNNING TOTALS
    // ==========================================

    const runningTotals = {};

    players.forEach(player => {runningTotals[player.id] = {
                playerId:
                    player.id,
                playerName:
                    player.name,
                wins: 0
            };
        }
    );

    // ==========================================
    // ADD PERIOD POINTS
    // ==========================================

    results.forEach(period => {
            period.players.forEach(player => {
                    if (player.periodPoints > 0) {
                        runningTotals[player.playerId].wins += player.periodPoints;
                    }
                }
            );
        }
    );

    // ==========================================
    // SORT RUNNING TOTALS
    // ==========================================

    const sortedRunningTotals = Object.values(runningTotals).sort((a, b) => b.wins - a.wins);

    // ==========================================
    // RETURN RESULT
    // ==========================================

    return {
        periods:
            results,
        runningTotals:
            sortedRunningTotals
    };
}

// ============================ START ============================

startup();