
const appData = {season: null, players: [], scores: [], competitionPeriods: []};

// =============== GET DATA FROM THE FPL LEAGUE API ===============

async function loadSeasonData() {

    console.log("data.js: loadSeasonData Called");

    const activeSeason = await getActiveSeason();
    const data = await apiGet(
        `/seasons/${activeSeason.id}/data?active_only=true`
    );

    const season = mapSeason(data.season);
    const players = mapSeasonPlayers(data.players);
    const scores = mapSeasonScores(data.scores);
    const competitionPeriods = mapCompetitionPeriods(data.periods);

    Object.assign(appData, {season, players, scores, competitionPeriods});

    console.log("Application data loaded:");
}


async function getActiveSeason() {

    console.log("data.js: getActiveSeason Called");

    const data = await apiGet("/seasons/active");

    return mapSeason(data);

}

async function getSeasonPlayers(seasonId) {

    console.log("data.js: getSeasonPlayers Called");

    const data = await apiGet(
        `/seasons/${seasonId}/players?active_only=true`
    );

    return mapSeasonPlayers(data);

}

async function getSeasonScores(seasonId) {

    console.log("data.js: getSeasonScores Called");

    const data = await apiGet(
        `/seasons/${seasonId}/scores`
    );

    return mapSeasonScores(data);

}

async function getCompetitionPeriods(seasonId) {

    console.log("data.js: getCompetitionPeriods Called");

    const data = await apiGet(
        `/seasons/${seasonId}/periods`
    );

    return mapCompetitionPeriods(data);

}

async function getSeasons() {

    console.log("data.js: getSeasons Called");

    const data = await apiGet("/seasons");

    return data
        .sort((a, b) =>
            b.season_code.localeCompare(a.season_code)
        )
        .map(mapSeason);

}

async function getHistoricalPeriodScores(seasonId) {

    console.log("data.js: getHistoricalPeriodScores Called");

    const data = await apiGet(
        `/seasons/${seasonId}/period-scores`
    );

    return mapHistoricalPeriodScores(data);

}

async function getSeasonPrizes(seasonId) {

    console.log("data.js: getSeasonPrizes Called");

    const data = await apiGet(
        `/seasons/${seasonId}/prizes`
    );

    return mapSeasonPrizes(data, seasonId);

}

// =============== API DATA MAPPING ===============

function mapSeason(data) {

    return {
        id: data.id,
        seasonCode: data.season_code,
        name: data.name,
        totalGameweeks: data.total_gameweeks,
        currentGameweek: data.current_gameweek,
        active: data.active,
        maxPlayers: data.max_players
    };

}

function mapSeasonPlayers(data) {

    return data
        .sort((a, b) =>
            (a.display_order ?? Infinity) -
            (b.display_order ?? Infinity)
        )
        .map(row => ({
            id: row.player_id,
            name: row.name,
            fplEntryId: row.fpl_entry_id,
            fplTeamName: row.fpl_team_name
        }));

}

function mapSeasonScores(data) {

    return data.map(row => ({
        playerId: row.player_id,
        gameweek: row.gameweek,
        fplPoints: Number(row.fpl_points) || 0,
        transferCost: Number(row.transfer_cost) || 0,
        adjustment: Number(row.adjustment) || 0,
        points: (Number(row.fpl_points) || 0) +
                (Number(row.adjustment) || 0),
        note: row.note,
        captainName: row.captain_name,
        captainPoints: row.captain_points !== null
            ? Number(row.captain_points)
            : null,
        captainMultiplier: row.captain_multiplier !== null
            ? Number(row.captain_multiplier)
            : null
    }));

}

function mapCompetitionPeriods(data) {

    return data
        .sort((a, b) =>
            a.period_number - b.period_number
        )
        .map(row => ({
            id: row.period_number,
            name: row.name,
            start: row.start_gameweek,
            end: row.end_gameweek
        }));

}

function mapHistoricalPeriodScores(data) {

    return data
        .sort((a, b) => a.period - b.period)
        .map(row => ({
            period: row.period,
            periodTotal: Number(row.period_total) || 0,
            playerId: row.player_id,
            playerName: row.player_name ?? "Unknown"
        }));

}

function mapSeasonPrizes(data, seasonId) {

    if (data === null) {

        throw new Error(
            `No prize settings configured for season ${seasonId}`
        );

    }

    return {
        entryFee: Number(data.entry_fee),
        overallPercent: Number(data.overall_percent),
        periodPercent: Number(data.period_percent),
        highestGameweekPercent: Number(data.highest_gameweek_percent),
        captainPercent: Number(data.captain_percent)
    };

}
