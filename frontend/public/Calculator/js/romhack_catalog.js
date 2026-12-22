(function () {
    const games = {
        "emerald-blitz": {
            id: "emerald-blitz",
            title: "Emerald Blitz",
            coverImage: "",
            description: "Official damage calculator for Pokémon Emerald Blitz.",
            sourceTitle: "Emerald Blitz",
            variants: [
                {
                    label: "Emerald Blitz",
                    source: "./index.html?data=emeraldblitz&gen=8&dmgGen=8&types=6&noSwitch=1&evs=0&view=calculator",
                    coverImage: "",
                    description: ""
                }
            ]
        }
    };

    const sections = [
        {
            id: "emerald-blitz",
            title: "Emerald Blitz",
            gameIds: ["emerald-blitz"]
        }
    ];

    window.romhackCatalog = {
        sections: sections,
        games: games
    };
    window.romhackGameIndex = games;
    window.romhackLinkOptions = [
        {
            gameId: "emerald-blitz",
            gameTitle: "Emerald Blitz",
            label: "Emerald Blitz",
            source: "./index.html?data=emeraldblitz&gen=8&dmgGen=8&types=6&noSwitch=1&evs=0&view=calculator"
        }
    ];
    window.romhackSourceTitles = {
        emeraldblitz: "Emerald Blitz"
    };
    window.getCalcDisplayTitle = function (title) {
        return title || "Emerald Blitz";
    };
})();
