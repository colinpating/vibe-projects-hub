/** Original exercise diagrams. IDs only select pre-drawn geometry. */
function pose(id) {
  const n='#183349', t='#43c4af', b='#8edecd', c='#fa765a', a='#ffe4ce',
        f='#c9dee1', s='#5c7d8a', w='#ffffff';
  const path=(d,fill='none',width=2.4,stroke=n)=>
    '<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>',
    lines=(pts,width,color)=>path('M'+pts,'none',width,color),
    circle=(x,y,r,fill,stroke=n,sw=2.3)=>
      '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>',
    move=(x,y,angle,body)=>'<g transform="translate('+x+' '+y+') rotate('+angle+')">'+body+'</g>',
    pipe=(p,width,fill,edge=n,sw=2.1)=>lines(p,width+sw*2,edge)+lines(p,width,fill),
    beam=(p,width=3)=>pipe(p,width,f,s,1.8),
    base=p=>lines(p,4,s),
    pad=p=>pipe(p,6,s),
    cable=p=>lines(p,2.4,s),
    arm=(p,far=false)=>pipe(p,6.4,far?'#efbfa6':a),
    leg=(p,far=false)=>pipe(p,7.8,far?'#efbfa6':a),
    short=p=>pipe(p,12,'#324e66'),
    shoe=(x,y,r=0)=>move(x,y,r,path('M-5-2 L2-2 Q4 0 9 1 Q12 2 11 5 L-6 5Z',w)+lines('-5 4H10',2.7,t)),
    weight=(x,y,r=9)=>circle(x,y,r,c)+circle(x,y,r*.37,w,n,1.7),
    db=(x,y,r=0)=>move(x,y,r,lines('-7 0H7',3.6,n)+pipe('-6 -4V4 M6 -4V4',4,c,n,1.8)),
    hand=(x,y)=>circle(x,y,3.6,a,n,1.9),
    head=(x,y,r=0,face='side')=>move(x,y,r,
      path('M-3 3V10H3V4Z',a,1.9)+
      (face==='back'?circle(0,0,7.6,n):circle(0,0,7.6,a)+
      path(face==='front'?'M-7 1Q-9 -8 0 -8Q9 -8 7 1L4 -3Q0 0 -5 -3Z':'M-5 5C-12 -1 -6 -10 2 -8Q8 -7 8 -3L0 -3L-3 0Z',n,1.6))),
    jersey=(sx,sy,hx,hy)=>move(sx,sy,Math.atan2(sx-hx,hy-sy)*180/Math.PI,
      path('M-8 2Q-7 -5 -2 -5L5 -4Q13 1 9 9L7 '+Math.hypot(sx-hx,hy-sy)+'H-8Z',t)),
    torso=(x,y,h,front=true)=>move(x,y,0,
      path('M-15 4Q-16 -3 -6 -4Q0 0 6 -4 Q16 -3 15 4L9 '+h+'H-9Z',t)+
      (front?lines('-4 -2Q0 4 4 -2',1.9,n):lines('0 1V11',2,b))),
    arrow=(p,x,y,r)=>path('M'+p,'none',3.7,c)+move(x,y,r,path('M-5 -4L2 0L-5 4Z',c,1.8,c)),
    stack=(x,y,h)=>move(x,y,0,beam('0 0V'+h)+base('-8 '+h+'H9')+
      pipe('-6 '+(h-9)+'H6M-6 '+(h-15)+'H6M-6 '+(h-21)+'H6',3.5,s,n,1.3)+circle(0,0,4.5,f,s)),
    feet=()=>leg('53 66L47 96 M75 66L81 96')+short('56 54L53 68 M72 54L75 68')+
      path('M53 49H75L77 65H51Z','#324e66')+shoe(81,96)+
      '<g transform="translate(128 0) scale(-1 1)">'+shoe(81,96)+'</g>';
  let svg='';
  switch(id) {
    case 'hack':
      svg=base('7 100H116')+beam('16 98L67 10 M16 98L17 38H48 M42 98L57 98')+
        beam('70 8L78 13L31 92',5)+pad('38 75L62 34')+
        pad('81 100L114 80')+weight(30,53,12)+
        leg('51 71L80 59L91 85',true)+shoe(92,86,-31)+
        head(79,29,28)+jersey(71,41,51,72)+
        leg('50 73L74 63L85 91')+short('51 73L67 66')+shoe(86,90,-31)+
        arm('69 43L63 60L79 50')+pad('60 35L80 46')+lines('80 46L85 51',3,n)+hand(81,48)+
        arrow('90 36L102 15',102,15,-60); break;
    case 'dbbench':
    case 'bench':
    case 'inclinebb':
    case 'inclinedb': {
      const bb=id==='bench'||id==='inclinebb', tilted=id==='inclinebb'||id==='inclinedb';
      const x=tilted?45:38,y=tilted?53:62,h=tilted?72:67,
        handY=y-32, handX=x+6;
      svg=base('12 99H108')+beam('24 99L55 78L79 99 M55 77V69')+
        (bb?beam('23 94V'+(handY+2)+'H34 M16 97H30'): '')+
        pad(tilted?'23 46L63 81H88':'15 76H85')+
        leg('71 '+h+'L96 66L109 94',true)+shoe(110,94)+
        arm([x+4,y-5,x+18,y-19,handX+13,handY-3].join(' '),true)+
        head(tilted?32:24,tilted?44:60,-(tilted?51:85))+
        jersey(x,y,70,h)+leg('69 '+h+'L89 66L94 94')+
        short('68 '+h+'L80 67')+shoe(95,94)+
        arm([x,y,x+5,y-16,handX,handY].join(' '))+
        (bb?weight(handX+15,handY-5,8)+lines(handX+' '+handY+'l15 -5',5,n)+
          weight(handX,handY,12):
          db(handX+14,handY-5,-15)+db(handX-1,handY+1,-15))+
        arrow((handX+30)+' '+(handY+23)+'v-17',handX+30,handY+6,-90);
      break;
    }
    case 'pulldown':
      svg=base('17 100H111')+stack(100,10,88)+beam('100 9H64')+
        cable('64 9V34')+circle(64,9,4,b,s)+
        beam('64 77V98')+pad('46 79H82')+
        leg('56 77L53 95M72 77L75 95')+short('55 69L54 78 M73 69L74 78')+
        shoe(76,94)+'<g transform="translate(128 0) scale(-1 1)">'+shoe(76,94)+'</g>'+
        pipe('24 42L37 35H91L104 42',2.8,c)+
        head(64,33,0,'back')+torso(64,46,24,false)+
        arm('51 47L39 58L33 38 M77 47L89 58L95 38')+
        hand(33,38)+hand(95,38)+
        arrow('16 26V49',16,49,90); break;
    case 'legcurl':
      svg=base('16 99H116')+stack(23,22,75)+beam('45 98L56 64H86 M57 97H93')+
        beam('85 58L79 85')+pad('40 32L48 66H80')+
        leg('59 58L87 59L87 89',true)+shoe(87,90)+
        head(54,19,-6)+jersey(53,32,58,57)+
        leg('58 59L80 61L73 88')+short('57 59L70 60')+shoe(73,89,7)+
        arm('53 33L43 46L45 60')+hand(46,59)+
        pad('72 51L84 52')+circle(85,61,5,s)+circle(65,84,7,c)+
        arrow('106 68Q106 86 92 90',92,90,163); break;
    case 'dblat':
      svg=feet()+head(64,14,0,'front')+torso(64,28,23)+
        arm('51 29L33 28L15 32 M77 29L95 28L113 32')+
        db(14,32,78)+db(114,32,-78)+
        arrow('26 67Q15 60 14 47',14,47,-96)+arrow('102 67Q113 60 114 47',114,47,-84); break;
    case 'cablelat':
      svg=stack(15,16,81)+arm('51 30L43 43L22 37')+
        feet()+head(64,14,0,'front')+torso(64,28,23)+
        cable('15 88L110 33')+circle(15,88,4,f)+
        arm('77 29L94 28L111 32')+pipe('106 28L115 36',3,c)+hand(110,32)+
        arrow('101 65Q112 55 113 43',113,43,-83); break;
    case 'curl':
      svg=base('16 100H112')+beam('24 99L54 66L74 99')+pad('19 31L54 70H79')+
        leg('64 62L88 61L100 94',true)+shoe(102,95)+
        arm('50 35L53 53L65 39',true)+db(66,38,25)+
        head(36,21,-30)+jersey(42,33,59,59)+leg('59 61L80 65L84 94')+
        short('59 61L72 63')+shoe(85,94)+
        arm('42 34L38 55L52 43')+db(53,43,40)+
        arrow('31 72Q48 76 54 60',54,60,-61); break;
    case 'crunch':
      svg=base('10 100H118')+stack(108,12,85)+beam('88 12H108')+
        circle(88,12,5,b,s)+cable('88 12L77 48')+
        leg('49 62L56 93L28 93',true)+shoe(26,93,174)+
        leg('45 65L48 94L21 92')+shoe(20,92,184)+short('45 66L47 80')+
        path('M36 65Q42 27 67 43Q75 48 73 58L60 61Q55 51 53 69Z',t)+
        head(76,62,93)+arm('65 53L56 70L71 59')+
        pipe('77 48L71 58',2.5,c)+hand(70,59)+
        arrow('44 22Q64 15 73 34',73,34,65); break;
    case 'rdl':
      svg=leg('40 48L56 68L55 95',true)+shoe(56,95)+
        arm('73 40L78 72',true)+weight(78,72,9)+
        head(84,34,62)+jersey(71,39,36,49)+
        leg('36 49L47 71L45 95')+short('36 49L43 63')+shoe(46,95)+
        lines('62 78L78 72',5,n)+arm('69 39L65 57L62 78')+weight(62,78,14)+
        arrow('111 50Q114 27 94 13',94,13,-145); break;
    case 'incline':
      svg=base('11 99H115')+beam('25 99L53 74H75 M54 75V99 M25 97V12H87')+
        pad('24 42L54 77H78')+beam('87 12L82 39')+weight(27,64,12)+
        leg('62 67L84 66L98 94',true)+shoe(99,94)+
        arm('48 41L71 42L95 25',true)+
        head(35,30,-32)+jersey(43,43,61,67)+leg('61 67L79 68L87 93')+short('61 67L73 68')+shoe(88,94)+
        arm('42 43L63 44L83 34')+pipe('83 30V42',3,c)+hand(83,35)+circle(87,12,5,f)+
        arrow('91 51L110 36',110,36,-37); break;
    case 'row':
      svg=base('15 100H117')+stack(107,16,82)+beam('33 96V67 M39 99L76 62L72 43 M56 98L85 58')+
        pad('20 68H52')+leg('37 59L65 63L80 94',true)+shoe(80,94)+
        head(50,18,12)+jersey(46,32,38,58)+
        leg('38 59L59 64L66 94')+short('38 59L50 62')+shoe(67,94)+
        pad('62 34L58 52')+arm('45 34L27 47L60 47')+
        cable('62 46H107')+pipe('65 40V51',3,c)+hand(63,46)+
        arrow('92 31H73',73,31,180); break;
    case 'cablerow':
      svg=base('10 97H116')+stack(111,18,76)+beam('21 96V77 M40 96V77')+pad('12 79H44')+
        leg('30 69L60 65L84 78',true)+shoe(86,76,-68)+
        head(28,24,-3)+jersey(27,38,29,68)+
        leg('29 69L57 63L79 79')+short('29 69L44 66')+shoe(80,80,-67)+
        pad('77 90L90 62')+arm('26 40L14 57L48 54')+cable('52 54L110 63')+
        pipe('51 49V58',3,c)+hand(49,54)+arrow('83 41H60',60,41,180); break;
    case 'legpress':
      svg=base('7 99H115')+beam('19 96L103 10 M33 96L114 16 M112 20V97')+
        pad('12 63L37 92L55 78')+pad('68 20L98 50')+weight(104,36,12)+
        leg('47 78L57 50L79 36',true)+shoe(78,35,-132)+head(18,49,-48)+
        jersey(26,59,48,79)+leg('47 77L53 51L70 41')+short('47 77L50 65')+
        shoe(73,39,-135)+arm('26 59L30 78L49 84')+hand(50,84)+
        arrow('87 79L101 63',101,63,-48); break;
    case 'triceps':
      svg=stack(18,16,81)+cable('18 91L52 15')+circle(18,91,4,f)+
        leg('70 66L60 94',true)+shoe(60,95)+
        head(84,27,13)+jersey(79,40,69,65)+
        leg('69 66L85 78L89 95')+short('69 66L80 74')+short('70 65L65 77')+shoe(90,95)+
        arm('78 39L73 17L54 15')+pipe('49 15L59 15',3,c)+hand(55,15)+
        arrow('93 10Q106 13 112 27',112,27,65); break;
    case 'calf':
      svg=base('13 101H111')+stack(24,19,80)+beam('24 28H94V95')+
        leg('59 58L61 86',true)+shoe(61,86,27)+
        head(62,14,0)+jersey(61,28,59,55)+leg('58 56L57 86')+short('58 56L58 69')+
        shoe(57,86,29)+pad('45 25H82')+pipe('82 26V37',2.8,c)+
        arm('61 31L70 46L82 34')+hand(82,33)+pad('64 97H83')+
        arrow('42 89V70',42,70,-90); break;
    default: svg=move(64,54,-33,pipe('-33 0H33',7,f)+
      pipe('-20 -15V15M20 -15V15',9,t)+pipe('-31 -9V9M31 -9V9',6,c));
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 108" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">'+svg+'</svg>';
}
