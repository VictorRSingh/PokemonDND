export type StoryStarter={id:string;number:number;name:string;types:readonly string[];rating:number;hp:number;ac:number};
export const storyChapters=[
 {number:1,title:'The Bellwater Expedition',milestone:'Restore the signal lamp',available:true},
 {number:2,title:'Into the Verdant Woods',milestone:'First Gym badge',available:false},
 {number:3,title:'The Forgotten Mines',milestone:'Second Gym badge',available:false},
 {number:4,title:'Tides of the Coast',milestone:'Third Gym badge',available:false},
 {number:5,title:'Shadows in the City',milestone:'Fourth Gym badge',available:false},
 {number:6,title:'The Frozen Summit',milestone:'Fifth Gym badge',available:false},
 {number:7,title:'Secrets of the Ancients',milestone:'Sixth Gym badge',available:false},
 {number:8,title:'The Volcanic Trials',milestone:'Seventh Gym badge',available:false},
 {number:9,title:'Road to Victory',milestone:'Eighth Gym badge',available:false},
 {number:10,title:'The Pokemon League',milestone:'Elite Four and Champion',available:false},
] as const;
