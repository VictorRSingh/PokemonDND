type DiceFaceProps = {
  sides: number;
  value: number;
  className?: string;
  motion?: 'normal' | 'fast';
};

export default function DiceFace({sides,value,className,motion}:DiceFaceProps){
  const shape=sides===4?'50,5 95,90 5,90':sides===6?'10,10 90,10 90,90 10,90':
    sides===8?'50,3 95,50 50,97 5,50':'50,3 95,28 95,72 50,97 5,72 5,28';
  const fill=sides===20&&value===20?'#a16207':sides===20&&value===1?'#991b1b':'#334155';
  const classes=[className,motion&&'dice-tumble',motion==='fast'&&'dice-fast'].filter(Boolean).join(' ');
  return <svg aria-hidden="true" viewBox="0 0 100 100" className={classes}>
    <polygon points={shape} fill={fill} stroke="#facc15" strokeWidth="2"/>
    <text x="50" y="59" textAnchor="middle" fill="white" fontSize="26">{value}</text>
  </svg>;
}
