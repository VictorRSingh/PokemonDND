export type LobbyPokemon={id:string;name:string;number:number;level:number;hp:number;max:number;moves:string[]};
export type LobbyPlayer={memberId:string;name:string;own:boolean;host:boolean;player:boolean;ready:boolean;selectionCurrent:boolean;party:LobbyPokemon[];leader:string|null;confirmedSelection?:{ids:string[];leader:string}};
export type AdventureLobby={campaignId:string;revision:number;definitionId:string|null;definitionTitle:string|null;configurationRevision:number|null;configurationCurrent:boolean;manager:boolean;open:boolean;canStart:boolean;players:LobbyPlayer[]};
