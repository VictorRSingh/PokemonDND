/** Gen I–VII handbook, appendix p.132, unambiguous SR 1/8–6 columns.
 * Missing higher-SR entries are unsupported, never approximated.
 */
const ratings=[0.125,0.25,0.5,1,2,3,4,5,6];
const table=[
[20,40,80,160,360,560,880,1400,1800],
[40,80,160,360,560,880,1400,1800,2300],
[80,150,340,530,840,1400,1700,2200,3000],
[140,320,500,790,1300,1700,2100,2800,3600],
[360,560,880,1400,1800,2300,3100,4000,4700],
[530,840,1400,1700,2200,3000,3800,4500,5500],
[820,1300,1700,2200,2900,3700,4400,5400,6200],
[1300,1700,2100,2800,3600,4300,5200,6100,7300],
[1600,2000,2700,3500,4200,5100,5900,7000,8100],
[2300,3100,4000,4700,5800,6700,8000,9200,10400],
[3000,3800,4500,5500,6500,7700,8800,10000,10800],
[3800,4400,5400,6300,7500,8600,9800,10500,11100],
[4300,5300,6200,7400,8500,9600,10300,10900,11400],
[5200,6000,7200,8300,9400,10100,10600,11200,11900],
[5900,7000,8100,9200,9900,10400,10900,11600,12700],
[6900,7900,8900,9600,10100,10700,11400,12400,13400],
[9200,10400,11200,11800,12400,13200,14400,15600,16800],
[10000,10800,11300,11900,12700,13800,15000,16100,17700],
[10500,11100,11700,12400,13500,14700,15800,17300,18800],
[10900,11400,12100,13200,14400,15500,16900,18400,19900]
];
export function handbookBattleXp(level:number,rating:number):number|undefined{
 return Number.isInteger(level)?table[level-1]?.[ratings.indexOf(rating)]:undefined;
}
/** Automated allocation adaptation: split one bounded pool by weights, round down once per recipient. */
export function allocateXp(pool:number,entered:readonly boolean[],reserveBasisPoints:number){
 if(!Number.isSafeInteger(pool)||pool<0||!Number.isInteger(reserveBasisPoints)||reserveBasisPoints<0||reserveBasisPoints>10000)throw Error('Invalid XP allocation');
 if(!entered.some(Boolean))return entered.map(()=>0);
 const weights=entered.map(v=>v?10000:reserveBasisPoints),sum=weights.reduce((a,b)=>a+b,0);
 return weights.map(weight=>Math.floor(pool*weight/sum));
}
