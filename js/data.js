
const appData = {
    season: null,
    players: [],
    gameweeks: [],
    selections: [],
    scores: [],
    competitionPeriods: [],
    chips: [],
    chipAvailability: []
};

// =============== GET DATA FROM THE FPL LEAGUE API ===============

async function loadSeasonData() {

    console.log("data.js: loadSeasonData Called");

    const activeSeason = await getActiveSeason();

    const data = await apiGet(
        `/seasons/${activeSeason.id}/data?active_only=true`
    );

    const season = mapSeason(data.season);
    const players = mapSeasonPlayers(data.players);
    const gameweeks = mapSeasonGameweeks(data.gameweeks);
    const selections = mapGameweekSelections(data.selections);
    const scores = mapSeasonScores(data.scores);
    const competitionPeriods = mapCompetitionPeriods(data.periods);
    const chips = mapPlayerChips(data.chips);
    const chipAvailability = mapSeasonChipAvailability(
        data.chip_availability
    );

    Object.assign(appData, {
        season,
        players,
        gameweeks,
        selections,
        scores,
        competitionPeriods,
        chips,
        chipAvailability
    });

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

function mapSeasonGameweeks(data) {

    if (!Array.isArray(data)) {
        throw new Error("Invalid season gameweek data");
    }

    const validStatuses = new Set([
        "pending",
        "legacy",
        "published"
    ]);

    return data.map(row => {

        if (!validStatuses.has(row.results_status)) {
            throw new Error(
                `Invalid publication status for GW${row.gameweek}`
            );
        }

        return {
            id: row.id,
            seasonId: row.season_id,
            gameweek: row.gameweek,
            finished: row.finished === true,
            dataChecked: row.data_checked ?? null,
            resultsStatus: row.results_status,
            selectionsLastImportedAt:
                row.selections_last_imported_at ?? null,
            resultsLastImportedAt:
                row.results_last_imported_at ?? null
        };

    });

}


function mapGameweekSelections(data) {

    if (!Array.isArray(data)) {
        throw new Error("Invalid gameweek selections data");
    }

    const seen = new Set();

    return data.map(row => {

        const requiredIds = [
            row.season_id,
            row.player_id,
            row.gameweek,
            row.captain_element_id,
            row.vice_captain_element_id
        ];

        if (
            requiredIds.some(
                value => !Number.isInteger(value) || value < 1
            ) ||
            typeof row.captain_name !== "string" ||
            !row.captain_name.trim() ||
            typeof row.vice_captain_name !== "string" ||
            !row.vice_captain_name.trim()
        ) {
            throw new Error(
                `Invalid selections for player ${row.player_id}, ` +
                `GW${row.gameweek}`
            );
        }

        const key =
            `${row.season_id}:${row.player_id}:${row.gameweek}`;

        if (seen.has(key)) {
            throw new Error(
                `Duplicate gameweek selections: ${key}`
            );
        }

        seen.add(key);

        return {
            seasonId: row.season_id,
            playerId: row.player_id,
            gameweek: row.gameweek,
            captainElementId: row.captain_element_id,
            captainName: row.captain_name,
            viceCaptainElementId: row.vice_captain_element_id,
            viceCaptainName: row.vice_captain_name,
            importedAt: row.imported_at
        };

    });

}

function mapSeasonScores(data) {

    return data.map(row => {

        const requiredFields = [
            "gross_points",
            "transfer_cost",
            "net_points",
            "adjustment",
            "league_points"
        ];

        for (const field of requiredFields) {

            if (!Number.isInteger(row[field])) {
                throw new Error(
                    `Invalid scoring field '${field}' ` +
                    `for player ${row.player_id}, ` +
                    `GW${row.gameweek}`
                );
            }

        }

        return {
            playerId: row.player_id,
            gameweek: row.gameweek,

            // Authoritative backend scoring fields
            grossPoints: row.gross_points,
            transferCost: row.transfer_cost,
            netPoints: row.net_points,
            adjustment: row.adjustment,
            leaguePoints: row.league_points,

            // Score metadata
            importedAt: row.imported_at,
            modifiedAt: row.modified_at,
            note: row.note,

            // Captain information
            captainName: row.captain_name,
            captainPoints: row.captain_points !== null
                ? Number(row.captain_points)
                : null,
            captainMultiplier: row.captain_multiplier !== null
                ? Number(row.captain_multiplier)
                : null
        };

    });

}

function mapPlayerChips(data) {

    if (!Array.isArray(data)) {

        throw new Error("Invalid player chip data");
    }

    return data.map(row => ({
        seasonId: row.season_id,
        playerId: row.player_id,
        gameweek: row.gameweek,
        chip: row.chip
    }));

}

function mapSeasonChipAvailability(data) {

    if (!Array.isArray(data)) {

        throw new Error("Invalid season chip availability data");
    }

    return data.map(row => ({
        seasonId: row.season_id,
        chip: row.chip,
        chipSet: row.chip_set,
        startGameweek: row.start_gameweek,
        endGameweek: row.end_gameweek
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
