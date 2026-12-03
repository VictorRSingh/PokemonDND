/** Gen I-VII handbook, Catching Pokemon. Pure calculation only.
 * No capture action or ownership transfer is authorized by this helper.
 */
export function captureDifficulty(input:{speciesRating:number;level:number;hp:number;trainerLevel:number}){
 const {speciesRating,level,hp,trainerLevel}=input;
 if(!Number.isFinite(speciesRating)||speciesRating<0||![level,trainerLevel].every(n=>Number.isInteger(n)&&n>=1&&n<=20)||!Number.isSafeInteger(hp)||hp<0)throw Error('Invalid capture evidence.');
 if(hp===0||level>trainerLevel)return null;
 return 10+Math.floor(speciesRating)+level+Math.floor(hp/10);
}
export const basicBallRules=Object.freeze({
 pokeball:{price:250,modifier:0},greatball:{price:500,modifier:5},ultraball:{price:1000,modifier:10},hyperball:{price:2400,modifier:20}
});

export type BallId=keyof typeof basicBallRules;
export const ballIds=['pokeball','greatball','ultraball','hyperball'] as const satisfies readonly BallId[];
